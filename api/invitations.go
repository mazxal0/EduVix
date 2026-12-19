package main

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/gofiber/fiber/v2"
)

func unavailable() error {
	return fiber.NewError(410, "Приглашение недействительно или уже использовано. Попросите преподавателя выдать новую ссылку.")
}

// The raw token is returned only when issued. Reissuing replaces the old digest.
func (s server) pupilInvite(c *fiber.Ctx) error {
	ctx := c.UserContext()
	owner, id := current(c).ID, parseID(c.Params("id"))
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var linked, archived bool
	err = tx.QueryRowContext(ctx, "SELECT account IS NOT NULL,archived FROM pupils WHERE owner=$1 AND id=$2 FOR UPDATE", owner, id).Scan(&linked, &archived)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	if linked || archived {
		return fiber.NewError(409, "Пригласить можно только активного ученика без аккаунта.")
	}
	if c.Method() == "DELETE" {
		if _, err = tx.ExecContext(ctx, "DELETE FROM pupil_invitations WHERE owner=$1 AND pupil=$2", owner, id); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
		return c.SendStatus(204)
	}
	token, err := publicToken()
	if err != nil {
		return err
	}
	var expires time.Time
	err = tx.QueryRowContext(ctx, `INSERT INTO pupil_invitations(owner,pupil,token_hash,expires_at)
 VALUES($1,$2,$3,now()+interval '7 days') ON CONFLICT(pupil) DO UPDATE
 SET token_hash=excluded.token_hash,issued_at=now(),expires_at=excluded.expires_at,used_at=NULL RETURNING expires_at`, owner, id, digest(token)).Scan(&expires)
	if err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.Status(201).JSON(fiber.Map{"token": token, "expires": expires})
}

// Only a teacher's public display name is needed before authentication.
func (s server) inviteInfo(c *fiber.Ctx) error {
	token := c.Params("token")
	return s.jsonQuery(c, `SELECT json_build_object('teacher',u.name,'personal',i.pupil IS NOT NULL)
 FROM users u LEFT JOIN pupil_invitations i ON i.owner=u.id AND i.token_hash=$2
 LEFT JOIN pupils p ON p.id=i.pupil WHERE u.active AND u.role='teacher' AND
 (u.invite=$1 OR (i.used_at IS NULL AND i.expires_at>now() AND NOT p.archived AND p.account IS NULL))`, token, digest(token))
}

// Serialize joins for one teacher so a general and personal link cannot
// concurrently create two cards for a single account.
func bindStudent(ctx context.Context, tx *sql.Tx, token string, student int64) error {
	if len(token) != 48 {
		return unavailable()
	}
	var owner int64
	var general bool
	hash := digest(token)
	err := tx.QueryRowContext(ctx, `SELECT s.owner,coalesce(u.invite=$1,false) FROM studios s JOIN users u ON u.id=s.owner
 WHERE u.role='teacher' AND u.active AND (u.invite=$1 OR EXISTS(SELECT 1 FROM pupil_invitations i WHERE i.owner=s.owner AND i.token_hash=$2))
 FOR UPDATE OF s FOR SHARE OF u`, token, hash).Scan(&owner, &general)
	if errors.Is(err, sql.ErrNoRows) {
		return unavailable()
	}
	if err != nil {
		return err
	}
	if general {
		_, err = tx.ExecContext(ctx, `INSERT INTO pupils(owner,account,name,subject,rate,duration)
 SELECT s.owner,u.id,u.name,s.subject,s.rate,s.duration FROM studios s JOIN users u ON u.id=$2 WHERE s.owner=$1 ON CONFLICT(owner,account) DO NOTHING`, owner, student)
		if err != nil {
			return err
		}
	} else {
		var id int64
		// Lock the card before its invitation, matching issue, archive and revoke.
		err = tx.QueryRowContext(ctx, `SELECT p.id FROM pupils p JOIN pupil_invitations i ON i.pupil=p.id
 WHERE p.owner=$1 AND NOT p.archived AND i.token_hash=$2 FOR UPDATE OF p`, owner, hash).Scan(&id)
		if errors.Is(err, sql.ErrNoRows) {
			return unavailable()
		}
		if err != nil {
			return err
		}
		var used bool
		var account sql.NullInt64
		err = tx.QueryRowContext(ctx, `SELECT p.account,i.used_at IS NOT NULL FROM pupils p JOIN pupil_invitations i ON i.pupil=p.id
 WHERE p.id=$1 AND i.token_hash=$2 AND i.expires_at>clock_timestamp() FOR UPDATE OF i`, id, hash).Scan(&account, &used)
		if errors.Is(err, sql.ErrNoRows) {
			return unavailable()
		}
		if err != nil {
			return err
		}
		if used || account.Valid {
			if used && account.Int64 == student {
				return nil
			}
			return unavailable()
		}
		var exists bool
		if err = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM pupils WHERE owner=$1 AND account=$2)", owner, student).Scan(&exists); err != nil {
			return err
		}
		if exists {
			return fiber.NewError(409, "Ваш аккаунт уже привязан к другой карточке этого преподавателя. Свяжитесь с преподавателем.")
		}
		if _, err = tx.ExecContext(ctx, "UPDATE pupils SET account=$1,updated_at=now() WHERE id=$2 AND owner=$3", student, id, owner); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "UPDATE pupil_invitations SET used_at=now() WHERE pupil=$1", id); err != nil {
			return err
		}
	}
	_, err = tx.ExecContext(ctx, "INSERT INTO roster(teacher_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING", owner, student)
	return err
}
func (s server) join(c *fiber.Ctx) error {
	ctx := c.UserContext()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = bindStudent(ctx, tx, c.Params("token"), current(c).ID); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
