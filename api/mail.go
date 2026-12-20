package main

import (
	"crypto/tls"
	"database/sql"
	"errors"
	"github.com/gofiber/fiber/v2"
	"net"
	"net/smtp"
	"os"
	"strings"
	"time"
)

func deliver(email, kind, token string, ru bool) error {
	host := os.Getenv("SMTP_HOST")
	port := os.Getenv("SMTP_PORT")
	origin := strings.TrimSuffix(os.Getenv("SITE_URL"), "/")
	if origin == "" {
		origin = "http://localhost:3000"
	}
	from := os.Getenv("MAIL_FROM")
	if !validEmail(from) || host == "" || port == "" {
		return errors.New("mail disabled")
	}
	conn, err := net.DialTimeout("tcp", net.JoinHostPort(host, port), 4*time.Second)
	if err != nil {
		return err
	}
	defer conn.Close()
	conn.SetDeadline(time.Now().Add(8 * time.Second))
	c, err := smtp.NewClient(conn, host)
	if err != nil {
		return err
	}
	defer c.Close()
	if host != "mailpit" {
		if err = c.StartTLS(&tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}); err != nil {
			return err
		}
		if user := os.Getenv("SMTP_USER"); user != "" {
			if err = c.Auth(smtp.PlainAuth("", user, os.Getenv("SMTP_PASSWORD"), host)); err != nil {
				return err
			}
		}
	}
	if err = c.Mail(from); err != nil {
		return err
	}
	if err = c.Rcpt(email); err != nil {
		return err
	}
	w, err := c.Data()
	if err != nil {
		return err
	}
	title := "Verify your email"
	if kind == "reset" {
		title = "Set a new password"
	}
	subject := "EduVix account"
	if ru {
		subject = "EduVix"
	}
	msg := "From: EduVix <" + from + ">\r\nTo: " + email + "\r\nSubject: " + subject + "\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + localMessage(ru, title) + ". " + localMessage(ru, "This link expires in 30 minutes.") + "\r\n" + origin + "/login#" + kind + "=" + token + "\r\n" + localMessage(ru, "Ignore this email if you did not request it.") + "\r\n"
	if _, err = w.Write([]byte(msg)); err != nil {
		return err
	}
	return w.Close()
}
func (s server) mailLink(c *fiber.Ctx) error {
	var input struct{ Email string }
	kind := "reset"
	if c.Path() == "/api/verify-email" {
		kind = "verify"
		input.Email = current(c).Email
	} else if err := decode(c, &input); err != nil {
		return err
	}
	email := strings.ToLower(strings.TrimSpace(input.Email))
	if !validEmail(email) {
		return bad("Check your email address")
	}
	token, err := sessionToken()
	if err != nil {
		return err
	}
	ru := russian(c)
	// Work asynchronously to keep the public response independent of account existence.
	go func() {
		var id int64
		if s.db.QueryRow("INSERT INTO account_links(actor,email,kind,hash,expires) SELECT id,email,$2,$3,now()+interval '30 minutes' FROM users WHERE email=$1 AND active ON CONFLICT(actor,kind) DO UPDATE SET hash=excluded.hash,email=excluded.email,expires=excluded.expires WHERE account_links.expires<now()+interval '29 minutes' RETURNING actor", email, kind, digest(token)).Scan(&id) != nil {
			return
		}
		if deliver(email, kind, token, ru) != nil {
			_, _ = s.db.Exec("DELETE FROM account_links WHERE hash=$1", digest(token))
		}
	}()
	return c.SendStatus(204)
}
func (s server) redeem(c *fiber.Ctx) error {
	var in struct{ Token, Kind, Password string }
	if err := decode(c, &in); err != nil {
		return err
	}
	if len(in.Token) != 64 || (in.Kind != "reset" && in.Kind != "verify") || (in.Kind == "reset" && !validPassword(in.Password)) {
		return bad("Check the link and password length")
	}
	tx, err := s.db.BeginTx(c.UserContext(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var id int64
	err = tx.QueryRow("DELETE FROM account_links a USING users u WHERE a.hash=$1 AND a.kind=$2 AND a.expires>now() AND u.id=a.actor AND u.active AND u.email=a.email RETURNING a.actor", digest(in.Token), in.Kind).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return bad("Link expired. Request a new one.")
	}
	if err != nil {
		return err
	}
	if in.Kind == "reset" {
		hash, e := passwordHash(in.Password)
		if e != nil {
			return e
		}
		if _, err = tx.Exec("UPDATE users SET password_hash=$2 WHERE id=$1", id, string(hash)); err != nil {
			return err
		}
		if _, err = tx.Exec("DELETE FROM bot_links WHERE owner=$1", id); err != nil {
			return err
		}
		_, err = tx.Exec("DELETE FROM sessions WHERE user_id=$1", id)
	} else {
		_, err = tx.Exec("UPDATE users SET verified=true WHERE id=$1", id)
	}
	if err != nil {
		return err
	}
	if err = recordSecurity(tx, c, id, in.Kind); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
