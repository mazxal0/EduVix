package main

import (
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"

	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/bcrypt"

	"strings"
	"time"
)

var encoding = base64.RawStdEncoding
var hashing = make(chan struct{}, 3)

func derive(password string, salt []byte) []byte {
	hashing <- struct{}{}
	defer func() { <-hashing }()
	return argon2.IDKey([]byte(password), salt, 3, 64*1024, 2, 32)
}
func passwordHash(password string) ([]byte, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return nil, err
	}
	return []byte("$argon2id$v=19$m=65536,t=3,p=2$" + encoding.EncodeToString(salt) + "$" + encoding.EncodeToString(derive(password, salt))), nil
}
func passwordOK(hash, password string) bool {
	if strings.HasPrefix(hash, "$2") {
		return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
	}
	p := strings.Split(hash, "$")
	if len(p) != 6 || p[1] != "argon2id" {
		return false
	}
	salt, e := encoding.DecodeString(p[4])
	want, f := encoding.DecodeString(p[5])
	return e == nil && f == nil && len(salt) == 16 && subtle.ConstantTimeCompare(want, derive(password, salt)) == 1
}
func (s server) access(c *fiber.Ctx) error {
	if c.Method() == "DELETE" && strings.HasPrefix(c.Path(), "/api/teacher/video/") {
		return c.Next()
	}
	if c.Method() != "GET" && c.Path() != "/api/teacher/studio" {
		var ok bool
		if err := s.db.QueryRow("SELECT greatest(trial_end,paid_until)>now() FROM studios WHERE owner=$1", current(c).ID).Scan(&ok); err != nil {
			return err
		}
		if !ok {
			return fiber.NewError(402, "Access expired. You can still view and export data.")
		}
	}
	return c.Next()
}
func (s server) visit(c *fiber.Ctx) error {
	var in struct{ Event string }
	if decode(c, &in) != nil || (in.Event != "landing_viewed" && in.Event != "registration_started") {
		return fiber.ErrBadRequest
	}
	_, err := s.db.Exec("INSERT INTO product_events(event) VALUES($1)", in.Event)
	if err != nil {
		return err
	}
	return c.SendStatus(204)
}
func (s server) product(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT json_build_object(
 'requests',(select coalesce(json_agg(r order by r.id),'[]') from plan_requests r where status='pending'),
 'teachers',(select coalesce(json_agg(t),'[]') from (select name,email,id,revision,trial_end,paid_until,plan from studios join users on owner=id where closed_at is null order by id desc)t),
 'audit',(select coalesce(json_agg(t),'[]') from (select owner,actor,event,created_at,result from changes where event like 'subscription_%' order by created_at desc limit 100)t),
 'metrics',(select json_build_object('DAU',count(distinct actor) filter(where created_at>now()-interval '1 day'),'WAU',count(distinct actor) filter(where created_at>now()-interval '7 days'),'MAU',count(distinct actor)) from product_events where event='active' and created_at>now()-interval '30 days'),
 'events',(select coalesce(json_object_agg(event,n),'{}') from (select event,count(*) n from product_events where event<>'active' group by event)t))`)
}
func (s server) subscription(c *fiber.Ctx) error {
	id := current(c).ID
	if c.Method() == "GET" {
		return s.list(c, "SELECT id,plan,months,amount,status,created_at FROM plan_requests WHERE owner=$1 ORDER BY id DESC LIMIT 20", id)
	}
	if c.Method() == "DELETE" {
		r, err := s.db.Exec("UPDATE plan_requests SET status='cancelled' WHERE owner=$1 AND id=$2 AND status='pending'", id, parseID(c.Params("id")))
		return affected(c, r, err)
	}
	var in struct {
		Plan   string
		Months int
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	list, err := plans()
	if err != nil {
		return err
	}
	amount, err := quote(list, in.Plan, in.Months)
	if err != nil {
		return err
	}
	var request int64
	err = s.db.QueryRow("INSERT INTO plan_requests(owner,plan,months,amount) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id", id, in.Plan, in.Months, amount).Scan(&request)
	if err == sql.ErrNoRows {
		return stale()
	}
	if err != nil {
		return err
	}
	return c.Status(201).JSON(fiber.Map{"id": request, "amount": amount})
}
func activate(tx *sql.Tx, in commandInput) (string, error) {
	list, err := plans()
	if err != nil {
		return "", err
	}
	if _, err = quote(list, in.Plan, in.Months); err != nil || !validText(strings.TrimSpace(in.Note), 200) {
		return "", bad("Choose a plan, duration and reason")
	}
	if in.ID != 0 {
		r, e := tx.Exec("UPDATE plan_requests SET status='approved' WHERE id=$1 AND owner=$2 AND plan=$3 AND months=$4 AND status='pending'", in.ID, in.Owner, in.Plan, in.Months)
		if e != nil {
			return "", e
		}
		if n, _ := r.RowsAffected(); n != 1 {
			return "", stale()
		}
	} else {
		var pending bool
		if err = tx.QueryRow("SELECT EXISTS(SELECT FROM plan_requests WHERE owner=$1 AND status='pending')", in.Owner).Scan(&pending); err != nil {
			return "", err
		}
		if pending {
			return "", bad("Review the pending request first")
		}
	}
	var until time.Time
	err = tx.QueryRow("UPDATE studios SET plan=$2,paid_until=greatest(now(),trial_end,paid_until)+make_interval(months=>$3) WHERE owner=$1 RETURNING paid_until", in.Owner, in.Plan, in.Months).Scan(&until)
	return until.Format(time.RFC3339), err
}
