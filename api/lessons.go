package main

import (
	"database/sql"
	"github.com/gofiber/fiber/v2"
	"strings"
	"time"
)

const localLayout = "2006-01-02T15:04"

func weekly(start time.Time, n int) ([]time.Time, error) {
	if n < 1 || n > 104 {
		return nil, bad("Choose 1 to 104 lessons")
	}
	result := make([]time.Time, n)
	for i := range result {
		t := start.AddDate(0, 0, i*7)
		if t.Hour() != start.Hour() {
			return nil, bad("Time falls within a clock change")
		}
		result[i] = t
	}
	return result, nil
}
func saveLesson(tx *sql.Tx, in commandInput, loc *time.Location, info []byte, out fiber.Map) error {
	var oldStart time.Time
	var series, state string
	var pupil, price int64
	if in.ID != 0 || in.Action != "lesson" {
		err := tx.QueryRow("SELECT series,starts,state,pupil,price FROM lessons WHERE owner=$1 AND id=$2", in.Owner, in.ID).Scan(&series, &oldStart, &state, &pupil, &price)
		if err != nil {
			return err
		}
		if state == "done" {
			return fiber.NewError(409, "Lesson already completed")
		}
	}
	if in.Action == "finish" {
		if state != "planned" && state != "moved" {
			return bad("Restore the lesson first")
		}
		if _, err := tx.Exec("INSERT INTO lesson_history(owner,lesson,snapshot) SELECT owner,id,to_jsonb(l) FROM lessons l WHERE owner=$1 AND id=$2", in.Owner, in.ID); err != nil {
			return err
		}
		if _, err := tx.Exec("UPDATE lessons SET state='done',info=info||$3::jsonb,updated_at=now() WHERE owner=$1 AND id=$2", in.Owner, in.ID, info); err != nil {
			return err
		}
		if price == 0 {
			return nil
		}
		var pack, unit int64
		err := tx.QueryRow("SELECT id,balance/left_count FROM packs WHERE owner=$1 AND pupil=$2 AND left_count>0 ORDER BY id LIMIT 1 FOR UPDATE", in.Owner, pupil).Scan(&pack, &unit)
		if err != nil && err != sql.ErrNoRows {
			return err
		}
		if err == nil {
			if in.Paid {
				return bad("This lesson is already covered by a package")
			}
			if _, err = tx.Exec("UPDATE packs SET balance=balance-$2,left_count=left_count-1 WHERE id=$1", pack, unit); err != nil {
				return err
			}
			if _, err = tx.Exec("UPDATE lessons SET price=$2,pack=$3 WHERE id=$1", in.ID, unit, pack); err != nil {
				return err
			}
			price = unit
		}
		if _, err := tx.Exec("INSERT INTO ledger(owner,pupil,lesson,amount,kind) VALUES($1,$2,$3,-($4::bigint),'charge')", in.Owner, pupil, in.ID, price); err != nil {
			return err
		}
		if in.Paid {
			in.Pupil = pupil
			in.Kind = "payment"
			in.Amount = price
			return record(tx, in)
		}
		return nil
	}
	if in.Action == "cancel" {
		switch in.State {
		case "cancelled", "student_cancelled", "missed":
		default:
			return bad("Enter a cancellation reason")
		}
	} else {
		if !validText(strings.TrimSpace(in.Subject), 80) {
			return bad("Enter a subject")
		}
		var id int64
		if err := tx.QueryRow("SELECT id FROM pupils WHERE owner=$1 AND id=$2 AND (NOT archived OR id=$3)", in.Owner, in.Pupil, pupil).Scan(&id); err != nil {
			return err
		}
	}
	start, e := time.ParseInLocation(localLayout, in.Starts, loc)
	if in.Action != "cancel" && (e != nil || start.Format(localLayout) != in.Starts || start.Year() < 2000 || start.Year() > 2150) {
		return bad("Check local time")
	}
	ids := []int64{}
	var times []time.Time
	if in.ID == 0 {
		series = in.Key
		times, e = weekly(start, in.Repeat)
		if e != nil {
			return e
		}
		ids = make([]int64, len(times))
	} else {
		if in.Scope != "all" && in.Scope != "future" && in.Scope != "one" {
			return bad("Select part of the series")
		}
		rows, err := tx.Query("SELECT id,starts FROM lessons WHERE owner=$1 AND series=$2 AND (id=$3 OR (state IN ('planned','moved') AND ($4='all' OR ($4='future' AND starts>=$5)))) ORDER BY starts", in.Owner, series, in.ID, in.Scope, oldStart)
		if err != nil {
			return err
		}
		defer rows.Close()
		// Apply a wall-clock delta, independent of DST offset.
		civil := func(t time.Time) time.Time { v, _ := time.Parse(localLayout, t.In(loc).Format(localLayout)); return v }
		for rows.Next() {
			var id int64
			var t time.Time
			if err = rows.Scan(&id, &t); err != nil {
				return err
			}
			ids = append(ids, id)
			if in.Action != "cancel" {
				wall := civil(t).Add(civil(start).Sub(civil(oldStart))).Format(localLayout)
				slot, err := time.ParseInLocation(localLayout, wall, loc)
				if err != nil || slot.Format(localLayout) != wall {
					return bad("This local time does not exist")
				}
				times = append(times, slot)
			}
		}
		if err = rows.Err(); err != nil {
			return err
		}
		if _, err = tx.Exec("INSERT INTO lesson_history(owner,lesson,snapshot) SELECT owner,id,to_jsonb(l) FROM lessons l WHERE owner=$1 AND id=ANY($2)", in.Owner, ids); err != nil {
			return err
		}
		if in.Action == "cancel" {
			_, err = tx.Exec("UPDATE lessons SET state=$3,updated_at=now() WHERE owner=$1 AND id=ANY($2)", in.Owner, ids, in.State)
			return err
		}
	}
	for i, t := range times {
		if ids[i] == 0 {
			e = tx.QueryRow("INSERT INTO lessons(owner,pupil,series,starts,duration,subject,price,info,state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'planned') RETURNING id", in.Owner, in.Pupil, series, t, in.Duration, in.Subject, in.Price, info).Scan(&ids[i])
		} else {
			_, e = tx.Exec("UPDATE lessons SET pupil=$3,starts=$4,duration=$5,subject=$6,price=$7,info=$8,state=CASE WHEN starts<>$4 THEN 'moved' ELSE 'planned' END,updated_at=now() WHERE owner=$1 AND id=$2", in.Owner, ids[i], in.Pupil, t, in.Duration, in.Subject, in.Price, info)
		}
		if e != nil {
			return e
		}
	}
	var clash time.Time
	e = tx.QueryRow(`SELECT a.starts FROM lessons a JOIN lessons b ON a.owner=b.owner AND a.id<>b.id
 WHERE a.owner=$1 AND a.id=ANY($2) AND b.state IN ('planned','moved','done')
 AND b.starts<a.starts+make_interval(mins=>a.duration) AND a.starts<b.starts+make_interval(mins=>b.duration) LIMIT 1`, in.Owner, ids).Scan(&clash)
	if e == nil {
		return fiber.NewError(409, "Schedule conflict "+clash.In(loc).Format("02.01.2006 15:04"))
	}
	if e != sql.ErrNoRows {
		return e
	}
	var blocked bool
	if err := tx.QueryRow(`SELECT EXISTS(SELECT FROM lessons a JOIN trials b ON b.owner=a.owner WHERE a.owner=$1 AND a.id=ANY($2) AND b.starts<a.starts+make_interval(mins=>a.duration) AND a.starts<b.starts+make_interval(mins=>b.duration))`, in.Owner, ids).Scan(&blocked); err != nil {
		return err
	}
	if blocked {
		return trialConflict()
	}
	out["ids"] = ids
	return nil
}
