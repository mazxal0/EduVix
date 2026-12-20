package main

import (
	"github.com/gofiber/fiber/v2"
	"strings"
)

func loginKey(c *fiber.Ctx) string {
	var in struct{ Email string }
	_ = decode(c, &in)
	return digest(strings.ToLower(strings.TrimSpace(in.Email)))
}
func (s server) cookieName() string {
	if s.secure {
		return "__Host-vektor_session"
	}
	return "vektor_session"
}
func (s server) revokeOthers(c *fiber.Ctx) error {
	_, err := s.db.ExecContext(c.UserContext(), "DELETE FROM sessions WHERE user_id=$1 AND token<>$2", current(c).ID, digest(c.Cookies(s.cookieName())))
	if err != nil {
		return err
	}
	_ = recordSecurity(s.db, c, current(c).ID, "others")
	return c.SendStatus(204)
}
