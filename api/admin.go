package main

import (
	"database/sql"
	"errors"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5/pgconn"
)

func (s server) users(c *fiber.Ctx) error {
	return s.list(c, "SELECT id,name,email,role,active,created_at FROM users WHERE closed_at IS NULL ORDER BY id")
}
func (s server) saveUser(c *fiber.Ctx) error {
	var in accountInput
	if err := decode(c, &in); err != nil {
		return err
	}
	in.Name, in.Email = strings.TrimSpace(in.Name), strings.ToLower(strings.TrimSpace(in.Email))
	if !validText(in.Name, 80) || !validEmail(in.Email) || (in.Password != "" && !validPassword(in.Password)) {
		return fiber.NewError(400, "Check your name, email and password (10–72 bytes)")
	}
	hash := ""
	if in.Password != "" {
		b, err := passwordHash(in.Password)
		if err != nil {
			return err
		}
		hash = string(b)
	}
	ctx := c.UserContext()
	target := parseID(c.Params("id"))
	if target == current(c).ID && in.Active != nil && !*in.Active {
		return fiber.NewError(400, "You cannot disable your own account")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var previous string
	if err = tx.QueryRowContext(ctx, "SELECT email FROM users WHERE id=$1 AND closed_at IS NULL FOR UPDATE", target).Scan(&previous); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return fiber.ErrNotFound
		}
		return err
	}
	r, err := tx.ExecContext(ctx, "UPDATE users SET name=$2,verified=verified AND email=$3,email=$3,password_hash=COALESCE(NULLIF($4,''),password_hash),active=COALESCE($5,active) WHERE id=$1", target, in.Name, in.Email, hash, in.Active)
	if err != nil {
		return accountError(err)
	}
	n, err := r.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return fiber.NewError(404, "Account not found")
	}
	if previous != in.Email || hash != "" || (in.Active != nil && !*in.Active) {
		if _, err = tx.Exec("DELETE FROM bot_links WHERE owner=$1", target); err != nil {
			return err
		}
		if _, err = tx.Exec("DELETE FROM account_links WHERE actor=$1", target); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "DELETE FROM sessions WHERE user_id=$1", target); err != nil {
			return err
		}
	}
	if err = recordSecurity(tx, c, target, "admin"); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
func accountError(err error) error {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" {
		return fiber.NewError(409, "Email already in use")
	}
	return err
}
func (s server) stats(c *fiber.Ctx) error {
	return s.jsonQuery(c, "SELECT json_build_object('users',(SELECT COUNT(*) FROM users WHERE closed_at IS NULL),'active',(SELECT COUNT(*) FROM users WHERE active),'teachers',(SELECT COUNT(*) FROM users WHERE active AND role='teacher'),'students',(SELECT COUNT(*) FROM users WHERE active AND role='student'),'works',(SELECT COUNT(*) FROM works),'attempts',(SELECT COUNT(*) FROM attempts),'recent',(SELECT COUNT(*) FROM attempts WHERE submitted_at >= now()-interval '7 days'))")
}
