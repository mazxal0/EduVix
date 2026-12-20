package main

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"
)

func publicToken() (string, error) {
	b := make([]byte, 24)
	_, err := rand.Read(b)
	return hex.EncodeToString(b), err
}
func (s server) register(c *fiber.Ctx) error {
	var in struct {
		accountInput
		Invite string
		Terms  string
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if in.Terms != legalEdition {
		return legalError()
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if (in.Role != "teacher" && in.Role != "student") || !validText(in.Name, 80) || !validEmail(in.Email) || !validPassword(in.Password) {
		return fiber.NewError(400, "Check name, email, role and password (10–72 bytes)")
	}
	if in.Invite != "" && in.Role != "student" {
		return fiber.NewError(400, "Invitation is for students only")
	}
	hash, err := passwordHash(in.Password)
	if err != nil {
		return err
	}
	ctx := c.UserContext()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	u := user{Name: in.Name, Email: in.Email, Role: in.Role, Theme: "system"}
	if err = tx.QueryRowContext(ctx, "INSERT INTO users(name,email,role,password_hash,terms_version) VALUES($1,$2,$3,$4,$5) RETURNING id", u.Name, u.Email, u.Role, string(hash), in.Terms).Scan(&u.ID); err != nil {
		return accountError(err)
	}
	if u.Role == "teacher" {
		if _, err = tx.ExecContext(ctx, "INSERT INTO studios(owner) VALUES($1)", u.ID); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "INSERT INTO product_events(actor,event) VALUES($1,'trial_started')", u.ID); err != nil {
			return err
		}
		if err = seedDemoTasks(ctx, tx, u.ID); err != nil {
			return err
		}
	}
	if in.Invite != "" {
		if err = bindStudent(ctx, tx, in.Invite, u.ID); err != nil {
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO product_events(actor,event) VALUES($1,'registration_completed')", u.ID); err != nil {
		return err
	}
	token, err := sessionToken()
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO sessions(token,user_id,expires_at,device) VALUES($1,$2,now()+interval '7 days',$3)", digest(token), u.ID, device(c)); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	_ = recordSecurity(s.db, c, u.ID, "register")
	s.cookie(c, token, 604800)
	return c.Status(201).JSON(u)
}
func (s server) invite(c *fiber.Ctx) error {
	token, err := publicToken()
	if err != nil {
		return err
	}
	if err = s.db.QueryRowContext(c.UserContext(), "UPDATE users SET invite=CASE WHEN $3 THEN $2 ELSE COALESCE(invite,$2) END WHERE id=$1 RETURNING invite", current(c).ID, token, c.Query("rotate") == "1").Scan(&token); err != nil {
		return err
	}
	return c.JSON(fiber.Map{"token": token})
}

func selectedTasks(parameter string) string {
	return "WITH localized AS (" + localizedTasks + parameter + demoJoin + "), selected AS (SELECT t.id,t.subject,t.number,t.title,t.prompt,t.answer,t.points,t.format,t.media,t.solution,t.topic,t.difficulty,t.estimate,t.comparison,p.ord FROM jsonb_array_elements_text($5::jsonb) WITH ORDINALITY AS p(id,ord) JOIN localized t ON t.id=p.id::bigint WHERE t.teacher_id=$1 AND t.subject=$3), snapshot AS (SELECT jsonb_agg(to_jsonb(selected)-'ord' ORDER BY ord) AS tasks FROM selected HAVING COUNT(*)=$6 AND COUNT(DISTINCT id)=$6) "

}

func (s server) publishSet(c *fiber.Ctx, in workInput, ids []byte) error {
	token, err := publicToken()
	if err != nil {
		return err
	}
	var id int64
	query := selectedTasks("$13") + "INSERT INTO sets(teacher_id,token,subject,title,tasks,minutes,kind,due_date,max_attempts,feedback,instructions) SELECT $1,$2,$3,$4,tasks,$7,$8,NULLIF($9,'')::date,$10,$11,$12 FROM snapshot RETURNING id"
	err = s.db.QueryRowContext(c.UserContext(), query, current(c).ID, token, in.Subject, in.Title, string(ids), len(in.Tasks), in.Minutes, in.Kind, in.Due, in.MaxAttempts, in.Feedback, in.Instructions, demoOverlay(c)).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(400, "Check assignment contents")
	}
	if err != nil {
		return err
	}
	_, _ = s.db.Exec("INSERT INTO product_events(actor,event) VALUES($1,'homework_created')", current(c).ID)
	return c.Status(201).JSON(fiber.Map{"id": id, "token": token})
}
func (s server) sets(c *fiber.Ctx) error {
	return s.list(c, "SELECT id,token,title,subject,kind,minutes,max_attempts,feedback,jsonb_array_length(tasks) AS count FROM sets WHERE teacher_id=$1 ORDER BY id DESC", current(c).ID)
}
func (s server) setInfo(c *fiber.Ctx) error {
	return s.jsonQuery(c, "SELECT json_build_object('title',s.title,'kind',s.kind,'minutes',s.minutes,'subject',s.subject,'count',jsonb_array_length(s.tasks),'teacher',u.name) FROM sets s JOIN users u ON u.id=s.teacher_id AND u.active WHERE s.token=$1", c.Params("token"))
}
func (s server) claimSet(c *fiber.Ctx) error {
	var id int64
	err := s.db.QueryRowContext(c.UserContext(), "WITH available AS (SELECT s.* FROM sets s JOIN users u ON u.id=s.teacher_id AND u.active WHERE s.token=$1 FOR SHARE OF s) INSERT INTO works(teacher_id,student_id,subject,title,tasks,due_date,set_id,minutes,max_attempts,feedback,instructions) SELECT s.teacher_id,$2,s.subject,s.title,s.tasks,s.due_date,s.id,s.minutes,s.max_attempts,s.feedback,s.instructions FROM available s ON CONFLICT(set_id,student_id) DO UPDATE SET set_id=EXCLUDED.set_id RETURNING id", c.Params("token"), current(c).ID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "Assignment unavailable")
	}
	if err != nil {
		return err
	}
	return c.JSON(fiber.Map{"id": id})
}
func (s server) startWork(c *fiber.Ctx) error {
	var in struct{ Attempt int }
	if err := decode(c, &in); err != nil {
		return err
	}
	r, err := s.db.ExecContext(c.UserContext(), "UPDATE works SET started_at=COALESCE(started_at,now()) WHERE id=$1 AND student_id=$2 AND (($3=0 AND current_attempt=1) OR current_attempt=$3)", parseID(c.Params("id")), current(c).ID, in.Attempt)
	return affected(c, r, err)
}

func (s server) reviewWork(c *fiber.Ctx) error {
	var in struct {
		Points   []int
		Comments []string
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	ctx := c.UserContext()
	var raw, marksRaw []byte
	var attemptNumber int
	id := parseID(c.Params("id"))
	err := s.db.QueryRowContext(ctx, "SELECT w.tasks,a.marks,a.attempt_no FROM works w JOIN attempts a ON a.work_id=w.id WHERE w.id=$1 AND w.teacher_id=$2 AND a.attempt_no=COALESCE(NULLIF($3,0),w.current_attempt)", id, current(c).ID, parseID(c.Query("attempt"))).Scan(&raw, &marksRaw, &attemptNumber)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "Submission not found")
	}
	if err != nil {
		return err
	}
	var tasks []task
	var marks []bool
	if err = json.Unmarshal(raw, &tasks); err != nil {
		return err
	}
	if err = json.Unmarshal(marksRaw, &marks); err != nil {
		return err
	}
	if len(in.Points) != len(tasks) {
		return fiber.NewError(400, "Check scores")
	}
	if in.Comments != nil && len(in.Comments) != len(tasks) {
		return bad("Check scores")
	}
	for _, comment := range in.Comments {
		if len([]rune(comment)) > 1500 {
			return bad("Invalid data")
		}
	}
	var notes any
	if in.Comments != nil {
		buf, _ := json.Marshal(in.Comments)
		notes = string(buf)
	}
	score, manual := 0, false
	for i, t := range tasks {
		if t.Format == "extended" {
			manual = true
			if in.Points[i] < 0 || in.Points[i] > t.Points {
				return fiber.NewError(400, "Score exceeds the task limit")
			}
			score += in.Points[i]
			marks[i] = in.Points[i] == t.Points
		} else if marks[i] {
			in.Points[i] = t.Points
			score += t.Points
		} else {
			in.Points[i] = 0
		}
	}
	if !manual && notes == nil {
		return fiber.NewError(400, "No tasks require manual grading")
	}
	rawMarks, _ := json.Marshal(marks)
	rawPoints, _ := json.Marshal(in.Points)
	r, err := s.db.ExecContext(ctx, "UPDATE attempts SET score=$2,marks=$3::jsonb,manual_points=$4::jsonb,task_comments=coalesce($6::jsonb,task_comments),pending=false WHERE work_id=$1 AND attempt_no=$5", id, score, string(rawMarks), string(rawPoints), attemptNumber, notes)
	return affected(c, r, err)
}
