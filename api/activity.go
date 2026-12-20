package main

import (
	"database/sql"
	"github.com/gofiber/fiber/v2"
	"strings"
)

type recorder interface {
	Exec(string, ...any) (sql.Result, error)
}

func recordSecurity(db recorder, c *fiber.Ctx, owner int64, event string) error {
	_, err := db.Exec("INSERT INTO security_log(account,event,device) VALUES($1,$2,$3)", owner, event, device(c))
	return err
}
func device(c *fiber.Ctx) string {
	ua := c.Get("User-Agent")
	for _, d := range []string{"Android", "iPhone", "iPad", "Windows", "Macintosh", "Linux"} {
		if strings.Contains(ua, d) {
			return d
		}
	}
	return "—"
}
func (s server) activity(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT json_build_object(
 'sessions',(SELECT coalesce(json_agg(t),'[]') FROM (SELECT session_id AS id,device,expires_at,token=$2 AS current FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY (token=$2) DESC,session_id DESC)t),
 'events',(SELECT coalesce(json_agg(t),'[]') FROM (SELECT event,device,created_at FROM security_log WHERE account=$1 ORDER BY id DESC LIMIT 30)t))`, current(c).ID, digest(c.Cookies(s.cookieName())))
}
func (s server) revokeSession(c *fiber.Ctx) error {
	res, err := s.db.Exec("DELETE FROM sessions WHERE user_id=$1 AND session_id=$2 AND token<>$3", current(c).ID, parseID(c.Params("id")), digest(c.Cookies(s.cookieName())))
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return fiber.ErrNotFound
	}
	_ = recordSecurity(s.db, c, current(c).ID, "revoke")
	return c.SendStatus(204)
}
