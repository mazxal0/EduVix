package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"github.com/gofiber/fiber/v2"
	"net/url"
	"regexp"
	"strings"
	"time"
	_ "time/tzdata"
)

func bad(msg string) error { return fiber.NewError(400, msg) }
func stale() error {
	return fiber.NewError(409, "Data changed. Refresh and retry.")
}
func (s server) studio(c *fiber.Ctx) error {
	id := current(c).ID
	return s.jsonQuery(c, `SELECT json_build_object('settings',to_jsonb(s),'media_bytes',(select coalesce(sum(size_bytes),0) from media where teacher_id=$1),'active',greatest(s.trial_end,s.paid_until)>now(),
 'pupils',(select coalesce(json_agg(to_jsonb(p)||jsonb_build_object('remaining',(SELECT coalesce(sum(left_count),0) FROM packs WHERE pupil=p.id),'invite_until',i.expires_at,'account_name',u.name) order by p.name,p.id),'[]') from pupils p left join pupil_invitations i on p.id=i.pupil and i.used_at is null and i.expires_at>now() left join users u on u.id=p.account where p.owner=$1),
 'lessons',(select coalesce(json_agg(l order by l.starts),'[]') from lessons l where owner=$1),
 'ledger',(select coalesce(json_agg(e order by e.id desc),'[]') from ledger e where owner=$1))
 FROM studios s WHERE owner=$1`, id)
}

type commandInput struct {
	Action, Key, Name, Subject, Starts, State, Scope, Zone, Kind, Method, Note, Plan string
	Owner, Revision, ID, Pupil, Amount, Rate, Price, Lead                            int64
	Duration, Repeat, Step, DayStart, DayEnd, Size, Months                           int
	Archived, Paid, Future                                                           bool
	Info                                                                             map[string]string
}

var requestKey = regexp.MustCompile("^[a-zA-Z0-9_-]{12,90}$")

func (s server) command(c *fiber.Ctx) error {
	var in commandInput
	if err := decode(c, &in); err != nil {
		return err
	}
	actor := current(c)
	if !requestKey.MatchString(in.Key) {
		return bad("Missing operation key")
	}
	if actor.Role == "admin" {
		if in.Action != "activate" {
			return fiber.ErrForbidden
		}
	} else {
		in.Owner = actor.ID
		if in.Action == "activate" {
			return fiber.ErrForbidden
		}
	}
	ctx := c.UserContext()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var revision int64
	var zone string
	var active, renew bool
	err = tx.QueryRowContext(ctx, "SELECT revision,zone,greatest(trial_end,paid_until)>now(),paid_until IS NOT NULL FROM studios WHERE owner=$1 FOR UPDATE", in.Owner).Scan(&revision, &zone, &active, &renew)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	var old string
	var result []byte
	fingerprint := digest(string(c.Body()))
	err = tx.QueryRow("SELECT fingerprint,result FROM changes WHERE owner=$1 AND request=$2 AND actor=$3", in.Owner, in.Key, actor.ID).Scan(&old, &result)
	if err == nil {
		if old != fingerprint {
			return stale()
		}
		c.Type("json")
		return c.Send(result)
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if revision != in.Revision {
		return stale()
	}
	if !active && in.Action != "activate" && in.Action != "settings" {
		return fiber.NewError(402, "Access expired. View and export are available.")
	}
	if in.Info == nil {
		in.Info = map[string]string{}
	}
	info, _ := json.Marshal(in.Info)
	if len(info) > 16000 || len(in.Note) > 2000 || len(in.Subject) > 240 || in.Rate < 0 || in.Rate > 1000000000 || in.Price < 0 || in.Price > 1000000000 {
		return bad("Check field lengths and amount")
	}
	if raw := in.Info["link"]; raw != "" {
		u, e := url.Parse(raw)
		if e != nil || u.Hostname() == "" || u.Scheme != "https" {
			return bad("Meeting requires a link https://")
		}
	}
	if in.Action == "lesson" || in.Action == "pupil" || in.Action == "settings" || in.Action == "onboard" {
		if in.Duration < 5 || in.Duration > 720 {
			return bad("Duration must be 5 to 720 minutes")
		}
	}
	out := fiber.Map{"revision": revision + 1}
	event := in.Action
	switch in.Action {
	case "activate":
		var until string
		until, err = activate(tx, in)
		out["until"] = until
		out["plan"] = in.Plan
		out["months"] = in.Months
		out["reason"] = in.Note
		event = "subscription_started"
		if renew {
			event = "subscription_renewed"
		}
	case "settings", "onboard":
		if _, e := time.LoadLocation(in.Zone); e != nil || in.Zone == "" || in.Zone == "Local" || in.DayStart < 0 || in.DayEnd > 24 || in.DayStart >= in.DayEnd || in.Size < 0 || in.Size > 10000 || (in.Step != 15 && in.Step != 30 && in.Step != 60) {
			return bad("Check time zone, hours and interval")
		}
		_, err = tx.Exec("UPDATE studios SET subject=$2,rate=$3,duration=$4,zone=$5,step=$6,day_start=$7,day_end=$8,size=$9,onboarded=true WHERE owner=$1", in.Owner, in.Subject, in.Rate, in.Duration, in.Zone, in.Step, in.DayStart, in.DayEnd, in.Size)
		if in.Action == "onboard" {
			event = "onboarding_completed"
		}
	case "pupil":
		in.Name = strings.TrimSpace(in.Name)
		if !validText(in.Name, 100) {
			return bad("Enter student name")
		}
		if in.ID == 0 {
			err = tx.QueryRow("INSERT INTO pupils(owner,name,subject,rate,duration,info) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", in.Owner, in.Name, in.Subject, in.Rate, in.Duration, info).Scan(&in.ID)
			event = "student_created"
		} else {
			err = tx.QueryRow("UPDATE pupils SET name=$3,subject=$4,rate=$5,duration=$6,info=$7,archived=$8,updated_at=now() WHERE owner=$1 AND id=$2 RETURNING id", in.Owner, in.ID, in.Name, in.Subject, in.Rate, in.Duration, info, in.Archived).Scan(&in.ID)
			if err == nil && in.Archived {
				_, err = tx.Exec("DELETE FROM pupil_invitations WHERE owner=$1 AND pupil=$2 AND used_at IS NULL", in.Owner, in.ID)
			}
			if err == nil && in.Future {
				_, err = tx.Exec("INSERT INTO lesson_history(owner,lesson,snapshot) SELECT owner,id,to_jsonb(l) FROM lessons l WHERE owner=$1 AND pupil=$2 AND state IN ('planned','moved') AND starts>now()", in.Owner, in.ID)
				if err == nil {
					_, err = tx.Exec("UPDATE lessons SET price=$3,updated_at=now() WHERE owner=$1 AND pupil=$2 AND state IN ('planned','moved') AND starts>now()", in.Owner, in.ID, in.Rate)
				}
			}
		}
		out["id"] = in.ID
	case "lead":
		err = changeLead(tx, in, out)
	case "pack":
		event = "pack_created"
		var discount int
		if err = tx.QueryRow("SELECT discount FROM trials WHERE owner=$1 AND pupil=$2 AND stage='linked' AND ($3::bigint=0 OR lead=$3) FOR UPDATE", in.Owner, in.Pupil, in.Lead).Scan(&discount); err != nil && err != sql.ErrNoRows {
			return err
		}
		if discount > 0 {
			if in.Lead == 0 {
				return bad("Record discounted sale in CRM")
			}
			if in.Amount < 1 || in.Amount > 10000000000 {
				return bad("Check package size and price")
			}
			in.Amount = (in.Amount*int64(100-discount) + 50) / 100
		}
		if in.Repeat < 1 || in.Repeat > 100 || in.Amount < int64(in.Repeat) {
			return bad("Check package size and price")
		}
		in.Kind = "payment"
		if err = record(tx, in); err == nil {
			var pack int64
			err = tx.QueryRow("INSERT INTO packs(owner,pupil,left_count,balance,total) VALUES($1,$2,$3,$4,$3) RETURNING id", in.Owner, in.Pupil, in.Repeat, in.Amount).Scan(&pack)
			if err == nil {
				var lead int64
				err = tx.QueryRow(`UPDATE trials SET stage='won',pack=$3,sale=$4,sold_at=now() WHERE owner=$1 AND pupil=$2 AND stage='linked' AND ($5::bigint=0 OR lead=$5) RETURNING lead`, in.Owner, in.Pupil, pack, in.Amount, in.Lead).Scan(&lead)
				if err == sql.ErrNoRows {
					if in.Lead != 0 {
						return stale()
					}
					err = nil
				} else if err == nil {
					out["lead"] = lead
				}
			}
		}
	case "payment":
		err = record(tx, in)
		event = "payment_recorded"
	case "lesson", "finish", "cancel":
		var loc *time.Location
		loc, err = time.LoadLocation(zone)
		if err == nil {
			err = saveLesson(tx, in, loc, info, out)
		}
		if in.Action == "finish" {
			event = "lesson_completed"
		} else if in.Action == "lesson" && in.ID == 0 {
			event = "lesson_created"
		}
	default:
		return bad("Unknown operation")
	}
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	result, err = json.Marshal(out)
	if err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO changes(owner,actor,request,fingerprint,event,result) VALUES($1,$2,$3,$4,$5,$6)", in.Owner, actor.ID, in.Key, fingerprint, event, result); err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO product_events(actor,event) VALUES($1,$2)", in.Owner, event); err != nil {
		return err
	}
	if _, err = tx.Exec("UPDATE studios SET revision=revision+1,updated_at=now() WHERE owner=$1", in.Owner); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.JSON(out)
}
func record(tx *sql.Tx, in commandInput) error {
	if in.Amount <= 0 || in.Amount > 10000000000 {
		return bad("Check amount")
	}
	var cash int64
	if err := tx.QueryRow("SELECT coalesce(sum(amount) FILTER (WHERE kind IN ('payment','refund')),0) FROM pupils p LEFT JOIN ledger e ON e.owner=p.owner AND e.pupil=p.id WHERE p.owner=$1 AND p.id=$2 GROUP BY p.id", in.Owner, in.Pupil).Scan(&cash); err != nil {
		return err
	}
	switch in.Kind {
	case "refund":
		if cash < in.Amount {
			return bad("Refund exceeds payments received")
		}
		in.Amount = -in.Amount
	case "payment":
	case "debit", "credit":
		if strings.TrimSpace(in.Note) == "" {
			return bad("Enter a reason for adjustment")
		}
		if in.Kind == "debit" {
			in.Amount = -in.Amount
		}
	default:
		return bad("Select transaction type")
	}
	switch in.Method {
	case "cash", "card", "transfer", "sbp", "other":
	default:
		return bad("Select payment method")
	}
	_, err := tx.Exec("INSERT INTO ledger(owner,pupil,kind,amount,method,note) VALUES($1,$2,$3,$4,$5,$6)", in.Owner, in.Pupil, in.Kind, in.Amount, in.Method, in.Note)
	return err
}
