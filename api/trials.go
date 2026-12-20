package main

import (
	"database/sql"
	"github.com/gofiber/fiber/v2"
	"net/mail"
	"strings"
	"time"
)

func trialConflict() error {
	return fiber.NewError(409, "This time is unavailable. Choose another slot.")
}
func (s server) trials(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT coalesce(json_agg(json_build_object('id',id,'starts',starts,'duration',duration,'name',guest,'email',email) ORDER BY starts),'[]') FROM trials WHERE owner=$1 AND (starts>now() OR guest IS NOT NULL) AND pupil IS NULL`, current(c).ID)
}
func (s server) openTrials(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT coalesce(json_agg(json_build_object('id',t.id,'starts',starts,'duration',duration) ORDER BY starts),'[]') FROM trials t JOIN tutor_pages p USING(owner) JOIN users u ON u.id=p.owner WHERE p.published AND u.active AND u.role='teacher' AND p.slug=$1 AND guest IS NULL AND starts>now()`, c.Params("slug"))
}
func (s server) addTrial(c *fiber.Ctx) error {
	var in struct {
		Starts   time.Time
		Duration int
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if !in.Starts.After(time.Now()) || in.Duration < 10 || in.Duration > 180 {
		return fiber.NewError(400, "Choose a future time and 10–180 minutes.")
	}
	tx, err := s.db.BeginTx(c.UserContext(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	owner := current(c).ID
	if _, err = tx.Exec("SELECT owner FROM studios WHERE owner=$1 FOR UPDATE", owner); err != nil {
		return err
	}
	res, err := tx.Exec(`INSERT INTO trials(owner,starts,duration) SELECT $1,$2,$3 WHERE NOT EXISTS(
 SELECT FROM (SELECT starts,duration FROM lessons WHERE owner=$1 AND state IN ('planned','moved','done') UNION ALL SELECT starts,duration FROM trials WHERE owner=$1) b WHERE b.starts<$2::timestamptz+make_interval(mins=>$3) AND $2<b.starts+make_interval(mins=>b.duration))`, owner, in.Starts, in.Duration)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return trialConflict()
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
func (s server) bookTrial(c *fiber.Ctx) error {
	var in struct{ Name, Email, Source, Consent, Promo string }
	if err := decode(c, &in); err != nil {
		return err
	}
	if in.Consent != legalEdition {
		return legalError()
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	a, err := mail.ParseAddress(in.Email)
	if !validText(in.Name, 80) || err != nil || a.Address != in.Email || len(in.Email) > 254 {
		return fiber.NewError(400, "Check your name and email.")
	}
	token, err := publicToken()
	if err != nil {
		return err
	}
	in.Promo = strings.ToUpper(strings.TrimSpace(in.Promo))
	if len(in.Promo) > 24 {
		return bad("Invalid promo code")
	}
	res, err := s.db.ExecContext(c.UserContext(), `WITH reserved AS (UPDATE trials t SET lead=nextval('lead_number'),promo=$8,discount=coalesce(a.discount,0),source=$5,guest=$3,email=$4,booked=now(),consent_version=$6,withdrawal=$7 FROM tutor_pages p JOIN users u ON u.id=p.owner LEFT JOIN campaigns a ON a.owner=p.owner AND a.code=$8 AND a.active WHERE ($8='' OR a.code IS NOT NULL) AND t.owner=p.owner AND p.slug=$1 AND p.published AND u.active AND u.role='teacher' AND t.id=$2 AND t.starts>now() AND t.guest IS NULL RETURNING t.owner) INSERT INTO traffic(owner,source,booked) SELECT owner,$5,true FROM reserved`, c.Params("slug"), c.Params("id"), in.Name, in.Email, source(in.Source), in.Consent, digest(token), in.Promo)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		if in.Promo != "" {
			return bad("Check promo code and availability")
		}
		return trialConflict()
	}
	return c.JSON(fiber.Map{"token": token})
}
func (s server) withdrawTrial(c *fiber.Ctx) error {
	var in struct{ Token string }
	if err := decode(c, &in); err != nil {
		return err
	}
	if len(in.Token) != 48 {
		return fiber.ErrNotFound
	}
	tx, err := s.db.BeginTx(c.UserContext(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var owner, id int64
	if err = tx.QueryRow("UPDATE trials SET promo='',discount=0,lead=NULL,stage='new',source='',memo='',guest=NULL,email=NULL,booked=NULL,consent_version=NULL,withdrawal=NULL WHERE withdrawal=$1 AND starts>now() RETURNING owner,id", digest(in.Token)).Scan(&owner, &id); err != nil {
		if err == sql.ErrNoRows {
			return fiber.ErrNotFound
		}
		return err
	}
	if _, err = tx.Exec("DELETE FROM bot_sent WHERE owner=$1 AND event=$2 AND kind IN ('booking','trial')", owner, id); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
func (s server) cancelTrial(c *fiber.Ctx) error {
	res, err := s.db.ExecContext(c.UserContext(), "DELETE FROM trials WHERE owner=$1 AND id=$2 AND (guest IS NOT NULL)=$3 AND pupil IS NULL", current(c).ID, c.Params("id"), c.Query("booked") == "true")
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return trialConflict()
	}
	return c.SendStatus(204)
}
