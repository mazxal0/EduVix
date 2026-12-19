package main

import (
	"database/sql"
	"errors"

	"github.com/gofiber/fiber/v2"
)

func (s server) attemptSettings(c *fiber.Ctx) error {
	var in struct {
		MaxAttempts int
		Feedback    string
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if in.MaxAttempts < 1 || in.MaxAttempts > 10 || (in.Feedback != "each" && in.Feedback != "last" && in.Feedback != "never") {
		return fiber.NewError(400, "Проверьте количество попыток и показ ответов")
	}
	id := parseID(c.Params("id"))
	ctx := c.UserContext()
	if c.Params("resource") == "works" {
		result, err := s.db.ExecContext(ctx, "UPDATE works SET max_attempts=$3,feedback=$4 WHERE id=$1 AND teacher_id=$2 AND current_attempt<=$3", id, current(c).ID, in.MaxAttempts, in.Feedback)
		if err != nil {
			return err
		}
		n, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if n == 0 {
			return fiber.NewError(409, "Работа недоступна или число попыток меньше уже начатого")
		}
		return c.SendStatus(204)
	}
	if c.Params("resource") != "sets" {
		return fiber.NewError(404, "Настройки не найдены")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var owner int64
	err = tx.QueryRowContext(ctx, "SELECT teacher_id FROM sets WHERE id=$1 AND teacher_id=$2 FOR UPDATE", id, current(c).ID).Scan(&owner)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "Набор не найден")
	}
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "SELECT id FROM works WHERE set_id=$1 FOR UPDATE", id); err != nil {
		return err
	}
	var tooMany bool
	if err = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM works WHERE set_id=$1 AND current_attempt>$2)", id, in.MaxAttempts).Scan(&tooMany); err != nil {
		return err
	}
	if tooMany {
		return fiber.NewError(409, "У ученика уже начата попытка с большим номером")
	}
	if _, err = tx.ExecContext(ctx, "UPDATE sets SET max_attempts=$2,feedback=$3 WHERE id=$1", id, in.MaxAttempts, in.Feedback); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE works SET max_attempts=$2,feedback=$3 WHERE set_id=$1", id, in.MaxAttempts, in.Feedback); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.SendStatus(204)
}
