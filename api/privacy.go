package main

import (
	"github.com/gofiber/fiber/v2"
	"strings"
)

// Use a field allowlist. Do not include private teacher notes, answer keys or authentication material.
func (s server) privacy(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT json_build_object(
 'account',json_build_object('name',name,'role',role,'email',email,'registered',created_at,'theme',theme,'terms',terms_version,'verified',verified,'mfa',mfa_active),
 'publication',(SELECT json_build_object('published',published,'version',publication_version,'since',publication_at,'withdrawn',withdrawn_at,'profile',profile) FROM tutor_pages WHERE owner=$1),
 'telegram',EXISTS(SELECT FROM bot_links WHERE owner=$1 AND chat IS NOT NULL),
 'submissions',(SELECT coalesce(json_agg(json_build_object('title',w.title,'attempt',a.attempt_no,'answers',a.answers,'submitted',a.submitted_at)),'[]') FROM works w JOIN attempts a ON a.work_id=w.id WHERE w.student_id=$1)
 ) FROM users WHERE id=$1`, current(c).ID)
}
func (s server) closeAccount(c *fiber.Ctx) error {
	var in struct {
		Password, Code string
		Confirm        bool
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if !in.Confirm {
		return fiber.ErrBadRequest
	}
	id := current(c).ID
	tx, err := s.db.BeginTx(c.UserContext(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var hash string
	var mfa bool
	if err = tx.QueryRow("SELECT password_hash,mfa_active FROM users WHERE id=$1 AND active AND role<>'admin' FOR UPDATE", id).Scan(&hash, &mfa); err != nil {
		return fiber.ErrForbidden
	}
	if !validPassword(in.Password) || !passwordOK(hash, in.Password) {
		return fiber.NewError(401, "Incorrect email or password")
	}
	if mfa {
		if err = checkFactor(tx, id, strings.TrimSpace(in.Code)); err != nil {
			return err
		}
	}
	for _, q := range []string{
		"DELETE FROM sessions WHERE user_id=$1",
		"DELETE FROM recovery_codes WHERE account=$1",
		"DELETE FROM account_links WHERE actor=$1",
		"DELETE FROM plan_requests WHERE owner=$1",
		"DELETE FROM video_keys WHERE owner=$1",
		"DELETE FROM bot_links WHERE owner=$1",
		"DELETE FROM bot_sent WHERE owner=$1",
		"DELETE FROM trials WHERE owner=$1",
		"DELETE FROM traffic WHERE owner=$1",
		"DELETE FROM pupil_invitations WHERE owner=$1 OR pupil IN (SELECT id FROM pupils WHERE account=$1)",
		"UPDATE pupils SET account=NULL WHERE account=$1 OR owner=$1",
		"DELETE FROM roster WHERE student_id=$1 OR teacher_id=$1",
		"UPDATE tutor_pages SET published=false,profile='{}',withdrawn_at=now() WHERE owner=$1",
		"DELETE FROM security_log WHERE account=$1",
		"DELETE FROM test_orders WHERE owner=$1",
		"DELETE FROM product_events WHERE actor=$1",
		"UPDATE users SET active=false,closed_at=now(),email='!closed:'||id::text,name='—',password_hash='',invite=NULL,verified=false,mfa_active=false,mfa_secret=NULL,mfa_session=NULL,mfa_until=NULL,mfa_step=0 WHERE id=$1",
	} {
		if _, err = tx.Exec(q, id); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	s.cookie(c, "", -1)
	return c.SendStatus(204)
}
