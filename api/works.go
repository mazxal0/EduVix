package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"math/big"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
)

var decimal = regexp.MustCompile("^[+-]?([0-9]+([.,][0-9]*)?|[.,][0-9]+)$")

func equalAnswer(got, want string) bool {
	clean := func(v string) string { return strings.ToLower(strings.TrimSpace(strings.ReplaceAll(v, "−", "-"))) }
	got, want = clean(got), clean(want)
	if got == "" {
		return false
	}
	if decimal.MatchString(got) && decimal.MatchString(want) {
		a, aOK := new(big.Rat).SetString(strings.ReplaceAll(got, ",", "."))
		b, bOK := new(big.Rat).SetString(strings.ReplaceAll(want, ",", "."))
		if aOK && bOK {
			return a.Cmp(b) == 0
		}
	}
	return got == want
}
func validFormat(v string) bool { return v == "short" || v == "sequence" || v == "extended" }
func matches(t task, got string) bool {
	if t.Format == "extended" {
		return false
	}
	equals := equalAnswer
	if t.Comparison == "exact" {
		equals = func(a, b string) bool { return strings.TrimSpace(a) == strings.TrimSpace(b) }
	}
	for _, candidate := range strings.Split(t.Answer, "\n") {
		if t.Format != "sequence" {
			if equals(got, candidate) {
				return true
			}
			continue
		}
		actual, want := strings.Split(got, ";"), strings.Split(candidate, ";")
		if len(actual) != len(want) {
			continue
		}
		ok := true
		for i := range actual {
			if !equals(actual[i], want[i]) {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}
func grade(tasks []task, answers []string) (int, int, []bool) {
	score, total := 0, 0
	marks := make([]bool, len(tasks))
	for i, t := range tasks {
		total += t.Points
		if i < len(answers) && matches(t, answers[i]) {
			marks[i] = true
			score += t.Points
		}
	}
	return score, total, marks
}

// Preview uses the teacher's draft only and never creates an attempt.
func previewGrade(c *fiber.Ctx) error {
	var in struct {
		Tasks   []task
		Answers []string
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if len(in.Tasks) == 0 || len(in.Tasks) > 50 || len(in.Tasks) != len(in.Answers) {
		return fiber.ErrBadRequest
	}
	total, manual := 0, 0
	for _, t := range in.Tasks {
		if t.Points < 1 || t.Points > 10000 || len(t.Answer) > 10000 {
			return fiber.ErrBadRequest
		}
		if t.Format == "extended" {
			manual += t.Points
		} else {
			total += t.Points
		}
	}
	score, _, marks := grade(in.Tasks, in.Answers)
	return c.JSON(fiber.Map{"score": score, "total": total, "manual": manual, "marks": marks})
}

func (s server) tasks(c *fiber.Ctx) error {
	return s.list(c, "SELECT id,subject,number,title,prompt,answer,points,format,solution,media,topic,difficulty,estimate,comparison,demo_key FROM ("+localizedTasks+"$2"+demoJoin+") localized WHERE teacher_id=$1 ORDER BY subject,number,id", current(c).ID, demoOverlay(c))
}
func (s server) saveTask(c *fiber.Ctx) error {
	var t task
	if err := decode(c, &t); err != nil {
		return err
	}
	t.Topic = strings.TrimSpace(t.Topic)
	t.Title, t.Prompt, t.Answer = strings.TrimSpace(t.Title), strings.TrimSpace(t.Prompt), strings.TrimSpace(t.Answer)
	if t.Format == "" {
		t.Format = "short"
	}
	if t.Media == nil {
		t.Media = []string{}
	}
	if !validFormat(t.Format) || len(t.Media) > 12 || len([]rune(t.Solution)) > 5000 {
		return fiber.NewError(400, "Check format, solution and attachments")
	}
	for _, key := range t.Media {
		var owned bool
		if err := s.db.QueryRowContext(c.UserContext(), "SELECT EXISTS(SELECT 1 FROM media WHERE id=$1 AND teacher_id=$2)", key, current(c).ID).Scan(&owned); err != nil {
			return err
		}
		if !owned {
			return fiber.NewError(400, "Image unavailable")
		}
	}
	if t.Difficulty == "" {
		t.Difficulty = "basic"
	}
	if t.Estimate == 0 {
		t.Estimate = 5
	}
	if t.Comparison == "" {
		t.Comparison = "auto"
	}
	if len([]rune(t.Topic)) > 80 || (t.Difficulty != "basic" && t.Difficulty != "medium" && t.Difficulty != "hard") || t.Estimate < 1 || t.Estimate > 120 || (t.Comparison != "auto" && t.Comparison != "exact") {
		return fiber.NewError(400, "Check topic, difficulty, time and matching mode")
	}
	mediaJSON, _ := json.Marshal(t.Media)
	if !subject(t.Subject) || t.Number < 1 || t.Number > 99 || t.Points < 1 || t.Points > 10 || !validText(t.Title, 100) || !validText(t.Prompt, 5000) || (t.Format != "extended" && !validText(t.Answer, 2000)) || len([]rune(t.Answer)) > 2000 {
		return fiber.NewError(400, "Check task fields")
	}
	if c.Method() == "POST" {
		err := s.db.QueryRowContext(c.UserContext(), "INSERT INTO tasks(teacher_id,subject,number,title,prompt,answer,points,format,solution,media,topic,difficulty,estimate,comparison) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14) RETURNING id", current(c).ID, t.Subject, t.Number, t.Title, t.Prompt, t.Answer, t.Points, t.Format, t.Solution, string(mediaJSON), t.Topic, t.Difficulty, t.Estimate, t.Comparison).Scan(&t.ID)
		if err != nil {
			return err
		}
		return c.Status(201).JSON(t)
	}
	result, err := s.db.ExecContext(c.UserContext(), "UPDATE tasks SET subject=$3,number=$4,title=$5,prompt=$6,answer=$7,points=$8,format=$9,solution=$10,media=$11::jsonb,topic=$12,difficulty=$13,estimate=$14,comparison=$15 WHERE teacher_id=$1 AND id=$2", current(c).ID, parseID(c.Params("id")), t.Subject, t.Number, t.Title, t.Prompt, t.Answer, t.Points, t.Format, t.Solution, string(mediaJSON), t.Topic, t.Difficulty, t.Estimate, t.Comparison)
	return affected(c, result, err)
}
func (s server) removeTask(c *fiber.Ctx) error {
	r, err := s.db.ExecContext(c.UserContext(), "DELETE FROM tasks WHERE teacher_id=$1 AND id=$2", current(c).ID, parseID(c.Params("id")))
	return affected(c, r, err)
}
func (s server) students(c *fiber.Ctx) error {
	return s.list(c, "SELECT u.id,coalesce(p.name,u.name) AS name,u.email,COUNT(w.id)::int AS assigned,COUNT(a.work_id)::int AS completed,ROUND(AVG(a.score*100.0/a.total) FILTER (WHERE NOT a.pending))::int AS average FROM roster r JOIN users u ON u.id=r.student_id LEFT JOIN pupils p ON p.owner=r.teacher_id AND p.account=u.id LEFT JOIN works w ON w.student_id=u.id AND w.teacher_id=r.teacher_id LEFT JOIN attempts a ON a.work_id=w.id AND a.attempt_no=w.current_attempt WHERE r.teacher_id=$1 AND u.active GROUP BY u.id,p.name ORDER BY coalesce(p.name,u.name)", current(c).ID)
}
func (s server) assign(c *fiber.Ctx) error {
	var in workInput
	if err := decode(c, &in); err != nil {
		return err
	}
	in.Title = strings.TrimSpace(in.Title)
	if len([]rune(in.Instructions)) > 2000 {
		return fiber.NewError(400, "Instructions too long")
	}
	if in.MaxAttempts == 0 {
		in.MaxAttempts = 1
	}
	if in.Feedback == "" {
		in.Feedback = "each"
	}
	if in.MaxAttempts < 1 || in.MaxAttempts > 10 || (in.Feedback != "each" && in.Feedback != "last" && in.Feedback != "never") {
		return fiber.NewError(400, "Check attempts and answer visibility")
	}
	if !subject(in.Subject) || !validText(in.Title, 100) || len(in.Tasks) == 0 || len(in.Tasks) > 50 || in.Student < 0 || in.Minutes < 0 || in.Minutes > 600 || (in.Student == 0 && in.Kind != "set" && in.Kind != "exam") || (in.Kind == "exam" && in.Minutes == 0) {
		return fiber.NewError(400, "Enter title, format, duration and 1 to 50 tasks")
	}
	if in.Due != "" {
		if _, err := time.Parse("2006-01-02", in.Due); err != nil {
			return fiber.NewError(400, "Check deadline")
		}
	}
	ids, err := json.Marshal(in.Tasks)
	if err != nil {
		return err
	}
	if in.Student == 0 {
		return s.publishSet(c, in, ids)
	}
	query := selectedTasks("$12") + "INSERT INTO works(teacher_id,student_id,subject,title,due_date,tasks,minutes,max_attempts,feedback,instructions) SELECT $1,$2,$3,$4,NULLIF($7,'')::date,snapshot.tasks,$8,$9,$10,$11 FROM snapshot WHERE EXISTS(SELECT 1 FROM roster r JOIN users u ON u.id=r.student_id WHERE r.teacher_id=$1 AND r.student_id=$2 AND u.active AND u.role='student') RETURNING id"
	var id int64
	err = s.db.QueryRowContext(c.UserContext(), query, current(c).ID, in.Student, in.Subject, in.Title, string(ids), len(in.Tasks), in.Due, in.Minutes, in.MaxAttempts, in.Feedback, in.Instructions, demoOverlay(c)).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(400, "Student or tasks unavailable")
	}
	if err != nil {
		return err
	}
	_, _ = s.db.Exec("INSERT INTO product_events(actor,event) VALUES($1,'homework_created')", current(c).ID)
	return c.Status(201).JSON(fiber.Map{"id": id})
}
func scope(u user) string {
	if u.Role == "teacher" {
		return "w.teacher_id=$1"
	}
	return "w.student_id=$1"
}

const workColumns = "w.id,w.title,w.subject,w.due_date AS due,w.created_at,u.name AS student,jsonb_array_length(w.tasks) AS count,a.score,a.total,a.submitted_at,a.pending,w.minutes,w.started_at,CASE WHEN w.minutes>0 THEN w.started_at + w.minutes*interval '1 minute' END AS ends_at,w.max_attempts,w.current_attempt,w.feedback,a.attempt_no,w.instructions,a.teacher_comment"
const workJoin = " FROM works w JOIN users u ON u.id=w.student_id LEFT JOIN attempts a ON a.work_id=w.id AND a.attempt_no=w.current_attempt WHERE "

func (s server) reviews(c *fiber.Ctx) error {
	return s.list(c, "SELECT "+workColumns+" FROM works w JOIN users u ON u.id=w.student_id LEFT JOIN attempts a ON a.work_id=w.id WHERE w.teacher_id=$1 ORDER BY a.pending DESC NULLS LAST,a.submitted_at DESC,w.id DESC", current(c).ID)
}
func (s server) works(c *fiber.Ctx) error {
	u := current(c)
	return s.list(c, "SELECT "+workColumns+workJoin+scope(u)+" ORDER BY w.id DESC", u.ID)
}
func (s server) work(c *fiber.Ctx) error {
	u := current(c)
	join := " FROM works w JOIN users u ON u.id=w.student_id LEFT JOIN attempts a ON a.work_id=w.id AND a.attempt_no=COALESCE(NULLIF($4,0),w.current_attempt) WHERE "
	reveal := "($3='teacher' OR (a.work_id IS NOT NULL AND (w.feedback='each' OR (w.feedback='last' AND w.current_attempt>=w.max_attempts AND EXISTS(SELECT 1 FROM attempts last WHERE last.work_id=w.id AND last.attempt_no=w.current_attempt)))))"
	query := "SELECT row_to_json(q) FROM (SELECT " + workColumns + ", CASE WHEN " + reveal + " THEN w.tasks WHEN $3='student' AND w.minutes>0 AND w.started_at IS NULL AND a.work_id IS NULL THEN '[]'::jsonb ELSE (SELECT jsonb_agg(value-'answer'-'solution' ORDER BY ord) FROM jsonb_array_elements(w.tasks) WITH ORDINALITY AS t(value,ord)) END AS tasks,a.answers,a.marks,a.manual_points,a.task_comments" + join + scope(u) + " AND w.id=$2 AND ($4=0 OR a.work_id IS NOT NULL)) q"
	return s.jsonQuery(c, query, u.ID, parseID(c.Params("id")), u.Role, parseID(c.Query("attempt")))
}
func (s server) submit(c *fiber.Ctx) error {
	var in struct {
		Answers []string
		Attempt int
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	ctx := c.UserContext()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	id := parseID(c.Params("id"))
	var raw []byte
	var attempt int
	var validTime bool
	err = tx.QueryRowContext(ctx, "SELECT tasks,current_attempt,COALESCE(minutes=0 OR started_at + minutes*interval '1 minute' >= clock_timestamp(),false) FROM works WHERE id=$1 AND student_id=$2 FOR UPDATE", id, current(c).ID).Scan(&raw, &attempt, &validTime)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "Assignment not found")
	}
	if err != nil {
		return err
	}
	if !validTime || (in.Attempt == 0 && attempt > 1) || (in.Attempt != 0 && in.Attempt != attempt) {
		return fiber.NewError(409, "Attempt changed, not started or expired")
	}
	var tasks []task
	if err = json.Unmarshal(raw, &tasks); err != nil {
		return err
	}
	if len(in.Answers) != len(tasks) {
		return fiber.NewError(400, "Answer count must match task count")
	}
	for _, v := range in.Answers {
		if len([]rune(v)) > 5000 {
			return fiber.NewError(400, "Answer too long")
		}
	}
	score, total, marks := grade(tasks, in.Answers)
	pending := false
	for _, t := range tasks {
		if t.Format == "extended" {
			pending = true
		}
	}
	answersJSON, _ := json.Marshal(in.Answers)
	marksJSON, _ := json.Marshal(marks)
	result, err := tx.ExecContext(ctx, "INSERT INTO attempts(work_id,attempt_no,answers,marks,score,total,pending) VALUES($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7) ON CONFLICT DO NOTHING", id, attempt, string(answersJSON), string(marksJSON), score, total, pending)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return fiber.NewError(409, "Attempt already submitted")
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.Status(201).JSON(fiber.Map{"score": score, "total": total, "attempt": attempt})
}
func (s server) retryWork(c *fiber.Ctx) error {
	var in struct{ Attempt int }
	if err := decode(c, &in); err != nil {
		return err
	}
	ctx := c.UserContext()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	id := parseID(c.Params("id"))
	var number, limit int
	var submitted, expired bool
	var raw []byte
	err = tx.QueryRowContext(ctx, "SELECT current_attempt,max_attempts,tasks,EXISTS(SELECT 1 FROM attempts WHERE work_id=w.id AND attempt_no=w.current_attempt),COALESCE(minutes>0 AND started_at+minutes*interval '1 minute'<clock_timestamp(),false) FROM works w WHERE id=$1 AND student_id=$2 FOR UPDATE", id, current(c).ID).Scan(&number, &limit, &raw, &submitted, &expired)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "Assignment not found")
	}
	if err != nil {
		return err
	}
	if in.Attempt != number || number >= limit || (!submitted && !expired) {
		return fiber.NewError(409, "Retry unavailable. Refresh the page.")
	}
	if !submitted {
		var tasks []task
		if err = json.Unmarshal(raw, &tasks); err != nil {
			return err
		}
		answers := make([]string, len(tasks))
		_, total, marks := grade(tasks, answers)
		a, _ := json.Marshal(answers)
		m, _ := json.Marshal(marks)
		if _, err = tx.ExecContext(ctx, "INSERT INTO attempts(work_id,attempt_no,answers,marks,score,total) VALUES($1,$2,$3::jsonb,$4::jsonb,0,$5)", id, number, string(a), string(m), total); err != nil {
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, "UPDATE works SET current_attempt=current_attempt+1,started_at=NULL WHERE id=$1", id); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.JSON(fiber.Map{"attempt": number + 1})
}
func (s server) attemptHistory(c *fiber.Ctx) error {
	u := current(c)
	return s.list(c, "SELECT a.attempt_no,a.score,a.total,a.pending,a.submitted_at FROM works w JOIN attempts a ON a.work_id=w.id WHERE "+scope(u)+" AND w.id=$2 ORDER BY a.attempt_no", u.ID, parseID(c.Params("id")))
}
func (s server) analytics(c *fiber.Ctx) error {
	u := current(c)
	filter := ""
	args := []any{u.ID}
	if c.Query("subject") != "" {
		if !subject(c.Query("subject")) {
			return fiber.NewError(400, "Unknown subject")
		}
		args = append(args, c.Query("subject"))
		filter += " AND w.subject=$2"
	}
	if u.Role == "teacher" && c.Query("student") != "" {
		args = append(args, parseID(c.Query("student")))
		filter += " AND w.student_id=$" + strconv.Itoa(len(args))
	}
	join := " FROM works w JOIN users u ON u.id=w.student_id JOIN attempts a ON a.work_id=w.id WHERE "
	return s.list(c, "SELECT "+workColumns+join+scope(u)+filter+" ORDER BY a.submitted_at DESC,a.attempt_no DESC", args...)
}
