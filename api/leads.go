package main

import (
	"database/sql"
	"github.com/gofiber/fiber/v2"
	"regexp"
	"strings"
)

func (s server) campaigns(c *fiber.Ctx) error {
	owner := current(c).ID
	if c.Method() == "POST" {
		var in struct {
			Code     string
			Discount int
			Active   bool
		}
		if err := decode(c, &in); err != nil {
			return err
		}
		in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
		if !regexp.MustCompile("^[A-Z0-9_-]{3,24}$").MatchString(in.Code) || in.Discount < 1 || in.Discount > 90 {
			return bad("Invalid promo code")
		}
		_, err := s.db.ExecContext(c.UserContext(), "INSERT INTO campaigns(owner,code,discount,active) VALUES($1,$2,$3,$4) ON CONFLICT(owner,code) DO UPDATE SET active=excluded.active,discount=excluded.discount", owner, in.Code, in.Discount, in.Active)
		if err != nil {
			return err
		}
		return c.SendStatus(204)
	}
	return s.jsonQuery(c, `SELECT coalesce(json_agg(t),'[]') FROM (SELECT c.code,c.discount,c.active,count(l.lead) bookings,count(l.sale) sales FROM campaigns c LEFT JOIN trials l ON l.owner=c.owner AND l.promo=c.code WHERE c.owner=$1 GROUP BY c.owner,c.code ORDER BY c.code)t`, owner)
}

func (s server) leads(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT coalesce(json_agg(t ORDER BY t.starts DESC),'[]') FROM (
 SELECT l.promo,l.discount,l.lead AS id,l.guest AS name,l.email,l.starts,l.duration,l.booked,l.stage,l.source,l.memo,l.pupil,l.sale,l.sold_at,p.total,p.left_count,
 (SELECT count(*) FROM lessons a WHERE a.owner=l.owner AND a.pupil=l.pupil AND a.state='done'
 AND a.starts>=l.sold_at AND a.starts<=now()) AS attended_count
 FROM trials l LEFT JOIN packs p ON p.owner=l.owner AND l.pack=p.id WHERE l.owner=$1 AND l.guest IS NOT NULL)t`, current(c).ID)
}
func changeLead(tx *sql.Tx, in commandInput, out fiber.Map) error {
	var stage, name, email string
	var started bool
	err := tx.QueryRow("SELECT stage,guest,email,starts<=now() FROM trials WHERE owner=$1 AND lead=$2 AND guest IS NOT NULL FOR UPDATE", in.Owner, in.Lead).Scan(&stage, &name, &email, &started)
	if err != nil {
		return err
	}
	switch in.State {
	case "note":
		_, err = tx.Exec("UPDATE trials SET memo=$3 WHERE owner=$1 AND lead=$2", in.Owner, in.Lead, strings.TrimSpace(in.Note))
		return err
	case "confirmed":
		if stage != "new" {
			return stale()
		}
	case "attended":
		if !started || (stage != "new" && stage != "confirmed") {
			return stale()
		}
	case "lost":
		if stage == "won" || stage == "lost" || !started {
			return stale()
		}
	case "linked":
		if stage != "attended" {
			return stale()
		}
		if in.Pupil == 0 {
			var duplicate bool
			err = tx.QueryRow(`SELECT EXISTS(SELECT FROM pupils p LEFT JOIN users u ON p.account=u.id WHERE p.owner=$1 AND (lower(trim(p.info->>'phone'))=lower($2) OR lower(u.email)=lower($2) OR p.id IN (SELECT pupil FROM trials WHERE owner=$1 AND lower(email)=lower($2))))`, in.Owner, email).Scan(&duplicate)
			if err != nil {
				return err
			}
			if duplicate {
				return fiber.NewError(409, "This email already has a record. Select it or restore the archived student.")
			}
			err = tx.QueryRow(`INSERT INTO pupils(owner,name,subject,rate,duration,info) SELECT owner,$2,subject,rate,duration,jsonb_build_object('phone',$3::text) FROM studios WHERE owner=$1 RETURNING id`, in.Owner, name, email).Scan(&in.Pupil)
			if err != nil {
				return err
			}
		} else {
			var ok bool
			err = tx.QueryRow("SELECT EXISTS(SELECT FROM pupils WHERE owner=$1 AND id=$2 AND NOT archived)", in.Owner, in.Pupil).Scan(&ok)
			if err != nil {
				return err
			}
			if !ok {
				return fiber.ErrNotFound
			}
		}
		var pending bool
		if err = tx.QueryRow("SELECT EXISTS(SELECT FROM trials WHERE owner=$1 AND pupil=$2 AND stage='linked')", in.Owner, in.Pupil).Scan(&pending); err != nil {
			return err
		}
		if pending {
			return fiber.NewError(409, "An open offer already exists for this student")
		}
		out["id"] = in.Pupil
		_, err = tx.Exec("UPDATE trials SET stage='linked',pupil=$3 WHERE owner=$1 AND lead=$2", in.Owner, in.Lead, in.Pupil)
		return err
	default:
		return fiber.ErrBadRequest
	}
	_, err = tx.Exec("UPDATE trials SET stage=$3 WHERE owner=$1 AND lead=$2", in.Owner, in.Lead, in.State)
	return err
}
