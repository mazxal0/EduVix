package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net/mail"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/fiber/v2/middleware/recover"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/minio/minio-go/v7"
)

//go:embed schema.sql
var schema string

type server struct {
	sandbox *sandboxShop
	db      *sql.DB
	secure  bool
	storage *minio.Client
	bucket  string
}
type user struct {
	Verified bool   `json:"verified"`
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Email    string `json:"email"`
	Role     string `json:"role"`
	Theme    string `json:"theme"`
}
type task struct {
	ID         int64    `json:"id"`
	Subject    string   `json:"subject"`
	Number     int      `json:"number"`
	Title      string   `json:"title"`
	Prompt     string   `json:"prompt"`
	Answer     string   `json:"answer,omitempty"`
	Points     int      `json:"points"`
	Format     string   `json:"format,omitempty"`
	Media      []string `json:"media,omitempty"`
	Solution   string   `json:"solution,omitempty"`
	Topic      string   `json:"topic"`
	Difficulty string   `json:"difficulty"`
	Estimate   int      `json:"estimate"`
	Comparison string   `json:"comparison"`
	DemoKey    string   `json:"demo_key,omitempty"`
}
type accountInput struct {
	Name, Email, Role, Password, Code string
	Active                            *bool
}
type workInput struct {
	Title, Subject, Due, Kind string
	Minutes                   int
	MaxAttempts               int
	Feedback                  string
	Instructions              string
	Student                   int64
	Tasks                     []int64
}

func main() {
	if os.Getenv("COOKIE_SECURE") == "true" {
		if _, err := mfaCipher(); err != nil {
			log.Fatal("Configure MFA_KEY before production startup")
		}
		for _, key := range []string{"ADMIN_PASSWORD", "PGPASSWORD", "S3_SECRET_KEY"} {
			value := os.Getenv(key)
			if strings.HasPrefix(value, "replace-this-") || len(value) < 16 {
				log.Fatalf("Set a unique production secret for %s (minimum 16 bytes)", key)
			}
		}
	}
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "user=vektor dbname=vektor sslmode=disable"
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		log.Fatal(err)
	}
	db.SetMaxOpenConns(12)
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	migration, err := db.BeginTx(ctx, nil)
	if err != nil {
		log.Fatal(err)
	}
	if _, err = migration.ExecContext(ctx, "SELECT pg_advisory_xact_lock(3489271)"); err != nil {
		log.Fatal(err)
	}
	for _, statement := range strings.Split(schema, ";") {
		if strings.TrimSpace(statement) != "" {
			if _, err = migration.ExecContext(ctx, statement); err != nil {
				log.Fatal(err)
			}
		}
	}
	if err = upgradeDemoLanguage(ctx, migration); err != nil {
		log.Fatal(err)
	}
	if err = migration.Commit(); err != nil {
		log.Fatal(err)
	}
	var exists bool
	if err = db.QueryRowContext(ctx, "SELECT EXISTS (SELECT 1 FROM users WHERE role='admin' AND active)").Scan(&exists); err != nil {
		log.Fatal(err)
	}
	if !exists {
		email, password := strings.ToLower(strings.TrimSpace(os.Getenv("ADMIN_EMAIL"))), os.Getenv("ADMIN_PASSWORD")
		if !validEmail(email) || !validPassword(password) {
			log.Fatal("Set ADMIN_EMAIL and ADMIN_PASSWORD (10–72 bytes)")
		}
		hash, err := passwordHash(password)
		if err != nil {
			log.Fatal(err)
		}
		if _, err = db.ExecContext(ctx, "INSERT INTO users(email,name,role,password_hash) VALUES($1,'Administrator','admin',$2) ON CONFLICT(email) DO NOTHING", email, string(hash)); err != nil {
			log.Fatal(err)
		}
	}
	if err = seedExistingTeachers(ctx, db); err != nil {
		log.Fatal(err)
	}
	storage, err := initStorage()
	if err != nil {
		log.Fatal(err)
	}
	s := server{sandbox: configuredShop(), db: db, secure: os.Getenv("COOKIE_SECURE") == "true", storage: storage, bucket: os.Getenv("S3_BUCKET")}
	address := os.Getenv("LISTEN_ADDR")
	if address == "" {
		address = ":8080"
	}
	if token := os.Getenv("TELEGRAM_BOT_TOKEN"); token != "" && os.Getenv("TELEGRAM_BOT_USERNAME") != "" {
		go s.telegram("https://api.telegram.org/bot" + token + "/")
	}
	log.Fatal(s.app().Listen(address))
}

func (s server) app() *fiber.App {
	app := fiber.New(fiber.Config{ProxyHeader: "X-EduVix-Client", EnableIPValidation: true, ReadTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second, BodyLimit: 6 << 20, ErrorHandler: func(c *fiber.Ctx, err error) error {
		var problem *fiber.Error
		if errors.As(err, &problem) {
			return c.Status(problem.Code).JSON(fiber.Map{"error": localMessage(russian(c), problem.Message)})
		}
		log.Printf("API error: %T", err)
		return c.Status(500).JSON(fiber.Map{"error": localMessage(russian(c), "Request failed")})
	}})
	app.Use(recover.New())
	api := app.Group("/api", func(c *fiber.Ctx) error {
		c.Set("Cache-Control", "no-store")
		kind := strings.ToLower(c.Get("Content-Type"))
		if c.Method() != "GET" && !strings.HasPrefix(kind, "application/json") && !(c.Path() == "/api/teacher/media" && c.Method() == "POST" && strings.HasPrefix(kind, "multipart/form-data;")) {
			return fiber.NewError(415, "Expected JSON")
		}
		return c.Next()
	})
	api.Get("/health", func(c *fiber.Ctx) error {
		ctx, cancel := context.WithTimeout(c.UserContext(), 2*time.Second)
		defer cancel()
		if s.db.PingContext(ctx) != nil {
			return fiber.NewError(503, "Database unavailable")
		}
		return c.JSON(fiber.Map{"ok": true})
	})
	api.Post("/forgot", limiter.New(limiter.Config{Max: 20, Expiration: time.Minute}), s.mailLink)
	api.Post("/redeem", limiter.New(limiter.Config{Max: 30, Expiration: time.Minute}), s.redeem)
	api.Post("/login", limiter.New(limiter.Config{Max: 60, Expiration: time.Minute}), limiter.New(limiter.Config{Max: 12, Expiration: time.Minute, SkipSuccessfulRequests: true, KeyGenerator: loginKey}), s.login)
	api.Post("/register", limiter.New(limiter.Config{Max: 60, Expiration: time.Minute}), s.register)
	api.Get("/share/:token", s.setInfo)
	api.Get("/join/:token", s.inviteInfo)
	api.Get("/tutors/:slug", s.publicTutor)
	api.Get("/tutors/:slug/trials", s.openTrials)
	api.Post("/tutors/:slug/trials/:id", limiter.New(limiter.Config{Max: 120, Expiration: time.Minute}), s.bookTrial)
	api.Post("/trial-withdrawal", limiter.New(limiter.Config{Max: 30, Expiration: time.Minute}), s.withdrawTrial)
	api.Post("/tutors/:slug/view", limiter.New(limiter.Config{Max: 600, Expiration: time.Minute}), s.trackView)

	api.Post("/visit", limiter.New(limiter.Config{Max: 300, Expiration: time.Minute}), s.visit)
	api.Post("/sandbox/yookassa", limiter.New(limiter.Config{Max: 120, Expiration: time.Minute}), s.sandboxNotice)
	auth := api.Group("", s.authenticate)
	auth.Get("/reminders", allow("teacher", "student"), s.reminders)
	auth.Put("/reminders", allow("teacher", "student"), s.reminders)
	auth.Get("/subscription", allow("teacher"), s.subscription)
	auth.Post("/subscription", allow("teacher"), limiter.New(limiter.Config{Max: 20, Expiration: time.Minute}), s.subscription)
	auth.Delete("/subscription/:id", allow("teacher"), s.subscription)
	auth.Get("/sandbox/orders", allow("teacher"), s.sandboxHistory)
	auth.Post("/sandbox/orders", allow("teacher"), limiter.New(limiter.Config{Max: 10, Expiration: time.Minute, KeyGenerator: func(c *fiber.Ctx) string { return strconv.FormatInt(current(c).ID, 10) }}), s.createSandbox)
	auth.Post("/sandbox/orders/:id/check", allow("teacher"), limiter.New(limiter.Config{Max: 30, Expiration: time.Minute}), s.checkSandbox)
	auth.Post("/join/:token", allow("student"), s.join)
	auth.Post("/share/:token/claim", allow("student"), s.claimSet)
	auth.Get("/media/:key", s.getImage)
	auth.Post("/works/:id/start", allow("student"), s.startWork)
	auth.Post("/works/:id/retry", allow("student"), s.retryWork)
	auth.Get("/works/:id/history", allow("teacher", "student"), s.attemptHistory)
	auth.Get("/me", func(c *fiber.Ctx) error { return c.JSON(current(c)) })
	auth.Put("/me", s.profile)
	auth.Post("/verify-email", limiter.New(limiter.Config{Max: 20, Expiration: time.Minute}), s.mailLink)
	auth.Post("/logout", s.logout)
	auth.Delete("/sessions/others", s.revokeOthers)
	auth.Get("/security", s.activity)
	auth.Get("/privacy", s.privacy)
	auth.Delete("/account", allow("teacher", "student"), limiter.New(limiter.Config{Max: 6, Expiration: time.Minute, KeyGenerator: func(c *fiber.Ctx) string { return strconv.FormatInt(current(c).ID, 10) }}), s.closeAccount)
	auth.Delete("/teacher/telegram", allow("teacher"), s.botSettings)
	auth.Delete("/sessions/:id", s.revokeSession)
	auth.Get("/mfa", s.mfaStatus)
	auth.Post("/mfa/:action", limiter.New(limiter.Config{Max: 10, Expiration: time.Minute, KeyGenerator: func(c *fiber.Ctx) string { return strconv.FormatInt(current(c).ID, 10) }}), s.mfaManage)
	auth.Get("/student/schedule", allow("student"), s.studentSchedule)
	auth.Get("/works", allow("teacher", "student"), s.works)
	auth.Get("/works/:id", allow("teacher", "student"), s.work)
	auth.Post("/works/:id/submit", allow("student"), s.submit)
	auth.Get("/analytics", allow("teacher", "student"), s.analytics)
	auth.Delete("/teacher/page", allow("teacher"), s.hideTutor)
	teacher := auth.Group("/teacher", allow("teacher"), s.access)
	teacher.Get("/studio", s.studio)
	teacher.Get("/page", s.tutorPage)
	teacher.Get("/telegram", s.botSettings)
	teacher.Post("/telegram", s.botSettings)

	teacher.Get("/traffic", s.traffic)
	teacher.Get("/trials", s.trials)
	teacher.Get("/leads", s.leads)
	teacher.Get("/campaigns", s.campaigns)
	teacher.Get("/video", s.video)
	teacher.Put("/video/:provider", s.video)
	teacher.Delete("/video/:provider", s.video)
	teacher.Post("/video/:provider", limiter.New(limiter.Config{Max: 10, Expiration: time.Minute}), s.video)
	teacher.Get("/telemost", telemost)
	teacher.Post("/telemost", limiter.New(limiter.Config{Max: 10, Expiration: time.Minute}), telemost)
	teacher.Post("/campaigns", s.campaigns)
	teacher.Post("/trials", s.addTrial)
	teacher.Delete("/trials/:id", s.cancelTrial)
	teacher.Put("/page", s.saveTutor)
	teacher.Get("/access", func(c *fiber.Ctx) error {
		return s.jsonQuery(c, "SELECT json_build_object('settings',to_jsonb(s),'active',greatest(trial_end,paid_until)>now()) FROM studios s WHERE owner=$1", current(c).ID)
	})
	teacher.Post("/studio", s.command)
	teacher.Get("/tasks", s.tasks)
	teacher.Post("/preview-grade", previewGrade)
	teacher.Post("/demo-bank", s.importDemoBank)
	teacher.Put("/works/:id/comment", s.commentAttempt)
	teacher.Post("/tasks", s.saveTask)
	teacher.Put("/tasks/:id", s.saveTask)
	teacher.Delete("/tasks/:id", s.removeTask)
	teacher.Get("/students", s.students)
	teacher.Post("/works", s.assign)
	teacher.Get("/sets", s.sets)
	teacher.Put("/:resource/:id/settings", s.attemptSettings)
	teacher.Post("/invite", s.invite)
	teacher.Post("/pupils/:id/invite", s.pupilInvite)
	teacher.Delete("/pupils/:id/invite", s.pupilInvite)
	teacher.Post("/media", limiter.New(limiter.Config{Max: 30, Expiration: time.Minute, KeyGenerator: func(c *fiber.Ctx) string { return strconv.FormatInt(current(c).ID, 10) }}), s.uploadImage)
	teacher.Get("/reviews", s.reviews)
	teacher.Put("/works/:id/review", s.reviewWork)
	teacher.Post("/generate", limiter.New(limiter.Config{Max: 10, Expiration: time.Minute, KeyGenerator: func(c *fiber.Ctx) string { return strconv.FormatInt(current(c).ID, 10) }}), s.generateTask)
	admin := auth.Group("/admin", allow("admin"))
	admin.Get("/users", s.users)
	admin.Put("/users/:id", s.saveUser)
	admin.Get("/stats", s.stats)
	admin.Get("/product", s.product)
	admin.Post("/subscription", s.command)
	return app
}
func current(c *fiber.Ctx) user { return c.Locals("user").(user) }
func allow(roles ...string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		for _, role := range roles {
			if current(c).Role == role {
				return c.Next()
			}
		}
		return fiber.NewError(403, "Permission denied")
	}
}
func sessionToken() (string, error) {
	b := make([]byte, 32)
	_, err := rand.Read(b)
	return hex.EncodeToString(b), err
}
func digest(raw string) string { h := sha256.Sum256([]byte(raw)); return hex.EncodeToString(h[:]) }
func (s server) authenticate(c *fiber.Ctx) error {
	token := c.Cookies(s.cookieName())
	if len(token) != 64 {
		return fiber.NewError(401, "Sign in")
	}
	var u user
	err := s.db.QueryRowContext(c.UserContext(), "SELECT u.id,u.name,u.email,u.role,u.theme,u.verified FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=$1 AND s.expires_at>now() AND u.active", digest(token)).Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Theme, &u.Verified)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(401, "Sign in")
	}
	if err != nil {
		return err
	}
	c.Locals("user", u)
	if c.Path() == "/api/me" {
		_, _ = s.db.ExecContext(c.UserContext(), "INSERT INTO product_events(actor,event) SELECT $1,'active' WHERE NOT EXISTS(SELECT 1 FROM product_events WHERE actor=$1 AND event='active' AND created_at>=current_date)", u.ID)
	}
	return c.Next()
}
func decode(c *fiber.Ctx, dst any) error {
	if json.Unmarshal(c.Body(), dst) != nil {
		return fiber.NewError(400, "Invalid data")
	}
	return nil
}
func validPassword(v string) bool { return len(v) >= 10 && len(v) <= 72 }
func validEmail(v string) bool {
	a, err := mail.ParseAddress(v)
	return err == nil && a.Address == v && len(v) <= 254
}
func validText(v string, max int) bool { return v != "" && len([]rune(v)) <= max }
func subject(v string) bool            { return v == "cs" || v == "math" }
func parseID(v string) int64           { n, _ := strconv.ParseInt(v, 10, 64); return n }
func (s server) cookie(c *fiber.Ctx, value string, maxAge int) {
	c.Cookie(&fiber.Cookie{Name: s.cookieName(), Value: value, Path: "/", HTTPOnly: true, Secure: s.secure, SameSite: "Lax", MaxAge: maxAge})
}
func (s server) login(c *fiber.Ctx) error {
	var in accountInput
	if err := decode(c, &in); err != nil {
		return err
	}
	var u user
	var hash string
	ctx := c.UserContext()
	err := s.db.QueryRowContext(ctx, "SELECT id,name,email,role,theme,verified,password_hash FROM users WHERE email=$1 AND active", strings.ToLower(strings.TrimSpace(in.Email))).Scan(&u.ID, &u.Name, &u.Email, &u.Role, &u.Theme, &u.Verified, &hash)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if !validPassword(in.Password) {
		return fiber.NewError(401, "Incorrect email or password")
	}
	if err != nil {
		derive(in.Password, make([]byte, 16))
		return fiber.NewError(401, "Incorrect email or password")
	}
	if !passwordOK(hash, in.Password) {
		_ = recordSecurity(s.db, c, u.ID, "failed")
		return fiber.NewError(401, "Incorrect email or password")
	}
	b := make([]byte, 32)
	if _, err = rand.Read(b); err != nil {
		return err
	}
	token := hex.EncodeToString(b)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var enabled bool
	err = tx.QueryRow("SELECT mfa_active FROM users WHERE id=$1 AND active AND password_hash=$2 AND email=$3 FOR UPDATE", u.ID, hash, u.Email).Scan(&enabled)
	if err != nil {
		return fiber.ErrUnauthorized
	}
	if enabled {
		if in.Code == "" {
			return fiber.NewError(428, "Enter an authenticator or recovery code")
		}
		if err = checkFactor(tx, u.ID, in.Code); err != nil {
			tx.Rollback()
			_ = recordSecurity(s.db, c, u.ID, "failed")
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, "DELETE FROM sessions WHERE expires_at<=now() OR token=$1", digest(c.Cookies(s.cookieName()))); err != nil {
		return err
	}
	res, err := tx.ExecContext(ctx, `INSERT INTO sessions(token,user_id,expires_at,device) SELECT $1,id,now()+interval '7 days',$5 FROM users WHERE id=$2 AND active AND password_hash=$3 AND email=$4 FOR UPDATE`, digest(token), u.ID, hash, u.Email, device(c))
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return fiber.ErrUnauthorized
	}
	event := "login"
	if enabled && len(strings.TrimSpace(in.Code)) == 16 {
		event = "recovery"
	}
	if err = recordSecurity(tx, c, u.ID, event); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	if strings.HasPrefix(hash, "$2") {
		if next, e := passwordHash(in.Password); e == nil {
			_, _ = s.db.ExecContext(ctx, "UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3", string(next), u.ID, hash)
		}
	}
	s.cookie(c, token, 604800)
	return c.JSON(u)
}
func (s server) logout(c *fiber.Ctx) error {
	if _, err := s.db.ExecContext(c.UserContext(), "DELETE FROM sessions WHERE token=$1", digest(c.Cookies(s.cookieName()))); err != nil {
		return err
	}
	_ = recordSecurity(s.db, c, current(c).ID, "logout")
	s.cookie(c, "", -1)
	return c.SendStatus(204)
}
func (s server) profile(c *fiber.Ctx) error {
	var in user
	if err := decode(c, &in); err != nil {
		return err
	}
	in.Name = strings.TrimSpace(in.Name)
	if !validText(in.Name, 80) || (in.Theme != "dark" && in.Theme != "light" && in.Theme != "system") {
		return fiber.NewError(400, "Check your name and theme")
	}
	u := current(c)
	if _, err := s.db.ExecContext(c.UserContext(), "UPDATE users SET name=$1,theme=$2 WHERE id=$3 AND closed_at IS NULL", in.Name, in.Theme, u.ID); err != nil {
		return err
	}
	u.Name, u.Theme = in.Name, in.Theme
	return c.JSON(u)
}
func (s server) list(c *fiber.Ctx, query string, args ...any) error {
	return s.jsonQuery(c, "SELECT COALESCE(json_agg(q),'[]'::json) FROM ("+query+") q", args...)
}
func (s server) jsonQuery(c *fiber.Ctx, query string, args ...any) error {
	var raw []byte
	err := s.db.QueryRowContext(c.UserContext(), query, args...).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "Record not found")
	}
	if err != nil {
		return err
	}
	c.Type("json")
	return c.Send(raw)
}
func affected(c *fiber.Ctx, result sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return fiber.NewError(404, "Record not found")
	}
	return c.SendStatus(204)
}
