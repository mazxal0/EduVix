package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"github.com/gofiber/fiber/v2"
	"github.com/pquerna/otp"
	"github.com/pquerna/otp/totp"
	"image/png"
	"os"
	"strings"
	"time"
)

func mfaCipher() (cipher.AEAD, error) {
	key, err := hex.DecodeString(os.Getenv("MFA_KEY"))
	if err != nil || len(key) != 32 {
		return nil, fiber.NewError(503, "Authenticator unavailable")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}
func badFactor() error { return fiber.NewError(401, "Invalid or already used code") }
func verifyFactor(id int64, enc []byte, code string, last int64) (int64, error) {
	a, err := mfaCipher()
	if err != nil {
		return 0, err
	}
	secret, err := a.Open(nil, nil, enc, []byte(fmt.Sprint(id)))
	if err != nil {
		return 0, fiber.NewError(503, "Authenticator unavailable")
	}
	now := time.Now().Unix() / 30
	for _, step := range []int64{now, now - 1, now + 1} {
		if step <= last {
			continue
		}
		ok, e := totp.ValidateCustom(code, string(secret), time.Unix(step*30, 0), totp.ValidateOpts{Period: 30, Skew: 0, Digits: otp.DigitsSix, Algorithm: otp.AlgorithmSHA1})
		if ok && e == nil {
			return step, nil
		}
	}
	return 0, badFactor()
}

// Call while holding the user row lock. Consume a code in the session transaction.
func checkFactor(tx *sql.Tx, id int64, code string) error {
	code = strings.TrimSpace(code)
	if len(code) == 16 {
		r, err := tx.Exec("DELETE FROM recovery_codes WHERE account=$1 AND hash=$2", id, digest(strings.ToLower(code)))
		if err != nil {
			return err
		}
		if n, _ := r.RowsAffected(); n == 1 {
			return nil
		}
		return badFactor()
	}
	var enc []byte
	var last int64
	if err := tx.QueryRow("SELECT mfa_secret,mfa_step FROM users WHERE id=$1 AND mfa_active", id).Scan(&enc, &last); err != nil {
		return err
	}
	step, err := verifyFactor(id, enc, code, last)
	if err != nil {
		return err
	}
	_, err = tx.Exec("UPDATE users SET mfa_step=$2 WHERE id=$1", id, step)
	return err
}
func (s server) mfaStatus(c *fiber.Ctx) error {
	_, e := mfaCipher()
	return s.jsonQuery(c, `SELECT json_build_object('available',$2::boolean,'active',mfa_active,'remaining',(SELECT count(*) FROM recovery_codes WHERE account=$1)) FROM users WHERE id=$1`, current(c).ID, e == nil)
}
func (s server) mfaManage(c *fiber.Ctx) error {
	var in struct{ Password, Code string }
	if err := decode(c, &in); err != nil {
		return err
	}
	u := current(c)
	action := c.Params("action")
	tx, err := s.db.BeginTx(c.UserContext(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var hash string
	var enabled bool
	if err = tx.QueryRow("SELECT password_hash,mfa_active FROM users WHERE id=$1 AND active FOR UPDATE", u.ID).Scan(&hash, &enabled); err != nil {
		return err
	}
	session := digest(c.Cookies(s.cookieName()))
	var valid bool
	if err = tx.QueryRow("SELECT EXISTS(SELECT FROM sessions WHERE user_id=$1 AND token=$2 AND expires_at>now())", u.ID, session).Scan(&valid); err != nil {
		return err
	}
	if !valid || !validPassword(in.Password) || !passwordOK(hash, in.Password) {
		return fiber.NewError(401, "Incorrect email or password")
	}
	out := fiber.Map{}
	switch action {
	case "setup":
		if enabled {
			return stale()
		}
		a, e := mfaCipher()
		if e != nil {
			return e
		}
		key, e := totp.Generate(totp.GenerateOpts{Issuer: "EduVix", AccountName: u.Email, SecretSize: 20})
		if e != nil {
			return e
		}
		pic, e := key.Image(288, 288)
		if e != nil {
			return e
		}
		var buf bytes.Buffer
		if e = png.Encode(&buf, pic); e != nil {
			return e
		}
		enc := a.Seal(nil, nil, []byte(key.Secret()), []byte(fmt.Sprint(u.ID)))
		_, err = tx.Exec("UPDATE users SET mfa_secret=$2,mfa_until=now()+interval '10 minutes',mfa_session=$3 WHERE id=$1", u.ID, enc, session)
		out["qr"] = "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
		out["secret"] = key.Secret()
	case "enable":
		var enc []byte
		if enabled || tx.QueryRow("SELECT mfa_secret FROM users WHERE id=$1 AND mfa_until>now() AND mfa_session=$2", u.ID, session).Scan(&enc) != nil {
			return stale()
		}
		step, e := verifyFactor(u.ID, enc, in.Code, 0)
		if e != nil {
			return e
		}
		_, err = tx.Exec("UPDATE users SET mfa_active=true,mfa_step=$2,mfa_session=NULL,mfa_until=NULL WHERE id=$1", u.ID, step)
	case "disable", "renew":
		if !enabled {
			return stale()
		}
		if err = checkFactor(tx, u.ID, in.Code); err != nil {
			return err
		}
		if action == "disable" {
			_, err = tx.Exec("UPDATE users SET mfa_active=false,mfa_secret=NULL,mfa_step=0 WHERE id=$1", u.ID)
		}
	default:
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	if action != "setup" {
		if _, err = tx.Exec("DELETE FROM recovery_codes WHERE account=$1", u.ID); err != nil {
			return err
		}
		if _, err = tx.Exec("DELETE FROM sessions WHERE user_id=$1 AND token<>$2", u.ID, session); err != nil {
			return err
		}
		if action != "disable" {
			codes := make([]string, 8)
			for i := range codes {
				var b [8]byte
				rand.Read(b[:])
				codes[i] = hex.EncodeToString(b[:])
				if _, err = tx.Exec("INSERT INTO recovery_codes(account,hash) VALUES($1,$2)", u.ID, digest(codes[i])); err != nil {
					return err
				}
			}
			out["codes"] = codes
		}
	}
	if err = recordSecurity(tx, c, u.ID, action); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.JSON(out)
}
