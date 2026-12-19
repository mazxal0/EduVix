package main

import (
	"context"
	"database/sql"
	_ "embed"

	"github.com/gofiber/fiber/v2"
)

//go:embed demo_tasks.json
var demoTasksJSON string

//go:embed demo_ru.json
var russianDemos string

func demoOverlay(c *fiber.Ctx) string {
	if russian(c) {
		return russianDemos
	}
	return "[]"
}

// Use the same projection for the teacher preview and the immutable published paper.
const localizedTasks = `SELECT t.id,t.teacher_id,t.subject,t.number,coalesce(d.title,t.title) title,
 coalesce(d.prompt,t.prompt) prompt,coalesce(d.answer,t.answer) answer,
 coalesce(d.solution,t.solution) solution,coalesce(d.topic,t.topic) topic,
 t.points,t.format,t.media,t.difficulty,t.estimate,t.comparison,t.demo_key
 FROM tasks t LEFT JOIN jsonb_to_recordset(`

const demoJoin = `::jsonb) d(key text,title text,prompt text,answer text,solution text,topic text,original text)
 ON t.demo_key=d.key AND d.original=encode(sha256(convert_to(concat_ws(chr(31),t.topic,t.title,t.prompt,t.answer,t.solution),'UTF8')),'hex')`

//go:embed legacy_demo_hashes.json
var legacyDemoHashes string

// Only replace unedited seed text. Keep IDs, teacher metadata and published snapshots.
func upgradeDemoLanguage(ctx context.Context, tx *sql.Tx) error {
	_, err := tx.ExecContext(ctx, `UPDATE tasks t SET topic=d.topic,title=d.title,prompt=d.prompt,answer=d.answer,solution=d.solution
 FROM jsonb_to_recordset($1::jsonb) d(key text,topic text,title text,prompt text,answer text,solution text),
 demo_imports i
 WHERE i.teacher_id=t.teacher_id AND i.version='2026-11-demo-1' AND t.demo_key=d.key
 AND encode(sha256(convert_to(concat_ws(chr(31),t.topic,t.title,t.prompt,t.answer,t.solution),'UTF8')),'hex')=($2::jsonb ->> d.key)`, demoTasksJSON, legacyDemoHashes)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, "UPDATE demo_imports SET version='english-v1' WHERE version='2026-11-demo-1'")
	return err
}

func seedDemoTasks(ctx context.Context, tx *sql.Tx, teacher int64) error {
	var id int64
	if err := tx.QueryRowContext(ctx, "SELECT id FROM users WHERE id=$1 FOR UPDATE", teacher).Scan(&id); err != nil {
		return err
	}
	var imported bool
	if err := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM demo_imports WHERE teacher_id=$1)", teacher).Scan(&imported); err != nil {
		return err
	}
	if imported {
		return nil
	}
	_, err := tx.ExecContext(ctx, "INSERT INTO tasks(teacher_id,subject,number,title,prompt,answer,points,format,solution,media,topic,difficulty,estimate,comparison,demo_key) SELECT $1,d.subject,d.number,d.title,d.prompt,d.answer,d.points,d.format,d.solution,d.media,d.topic,d.difficulty,d.estimate,d.comparison,d.key FROM jsonb_to_recordset($2::jsonb) AS d(key text,subject text,number int,title text,prompt text,answer text,points int,format text,solution text,media jsonb,topic text,difficulty text,estimate int,comparison text)", teacher, demoTasksJSON)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, "INSERT INTO demo_imports VALUES($1,'english-v1')", teacher)
	return err
}
func seedExistingTeachers(ctx context.Context, db *sql.DB) error {
	rows, err := db.QueryContext(ctx, "SELECT id FROM users WHERE role='teacher' AND NOT EXISTS(SELECT 1 FROM demo_imports d WHERE d.teacher_id=users.id)")
	if err != nil {
		return err
	}
	var teachers []int64
	for rows.Next() {
		var id int64
		if err = rows.Scan(&id); err != nil {
			rows.Close()
			return err
		}
		teachers = append(teachers, id)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	for _, id := range teachers {
		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			return err
		}
		if err = seedDemoTasks(ctx, tx, id); err != nil {
			tx.Rollback()
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}
func (s server) importDemoBank(c *fiber.Ctx) error {
	tx, err := s.db.BeginTx(c.UserContext(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = seedDemoTasks(c.UserContext(), tx, current(c).ID); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
func (s server) commentAttempt(c *fiber.Ctx) error {
	var in struct{ Comment string }
	if err := decode(c, &in); err != nil {
		return err
	}
	if len([]rune(in.Comment)) > 4000 {
		return fiber.NewError(400, "Comment is too long")
	}
	result, err := s.db.ExecContext(c.UserContext(), "UPDATE attempts a SET teacher_comment=$3 FROM works w WHERE w.id=a.work_id AND w.id=$1 AND w.teacher_id=$2 AND a.attempt_no=COALESCE(NULLIF($4,0),w.current_attempt)", parseID(c.Params("id")), current(c).ID, in.Comment, parseID(c.Query("attempt")))
	return affected(c, result, err)
}
