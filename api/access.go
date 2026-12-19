package main

import (
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/bcrypt"
	"os"
	"strings"
	"time"
)

var encoding = base64.RawStdEncoding
var hashing = make(chan struct{}, 3)

func derive(password string, salt []byte) []byte {
	hashing <- struct{}{}
	defer func() { <-hashing }()
	return argon2.IDKey([]byte(password), salt, 3, 64*1024, 2, 32)
}
func passwordHash(password string) ([]byte, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return nil, err
	}
	return []byte("$argon2id$v=19$m=65536,t=3,p=2$" + encoding.EncodeToString(salt) + "$" + encoding.EncodeToString(derive(password, salt))), nil
}
func passwordOK(hash, password string) bool {
	if strings.HasPrefix(hash, "$2") {
		return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil
	}
	p := strings.Split(hash, "$")
	if len(p) != 6 || p[1] != "argon2id" {
		return false
	}
	salt, e := encoding.DecodeString(p[4])
	want, f := encoding.DecodeString(p[5])
	return e == nil && f == nil && len(salt) == 16 && subtle.ConstantTimeCompare(want, derive(password, salt)) == 1
}
func (s server) access(c *fiber.Ctx) error {
	if c.Method() != "GET" && c.Path() != "/api/teacher/studio" {
		var ok bool
		if err := s.db.QueryRow("SELECT greatest(trial_end,paid_until)>now() FROM studios WHERE owner=$1", current(c).ID).Scan(&ok); err != nil {
			return err
		}
		if !ok {
			return fiber.NewError(402, "Срок доступа истёк. Данные доступны для чтения и экспорта.")
		}
	}
	return c.Next()
}
func (s server) visit(c *fiber.Ctx) error {
	var in struct{ Event string }
	if decode(c, &in) != nil || (in.Event != "landing_viewed" && in.Event != "registration_started") {
		return fiber.ErrBadRequest
	}
	_, err := s.db.Exec("INSERT INTO product_events(event) VALUES($1)", in.Event)
	if err != nil {
		return err
	}
	return c.SendStatus(204)
}
func (s server) product(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT json_build_object(
 'teachers',(select coalesce(json_agg(t),'[]') from (select name,email,id,revision,trial_end,paid_until,plan from studios join users on owner=id order by id desc)t),
 'audit',(select coalesce(json_agg(t),'[]') from (select owner,actor,event,created_at,result from changes where event like 'subscription_%' order by created_at desc limit 100)t),
 'metrics',(select json_build_object('DAU',count(distinct actor) filter(where created_at>now()-interval '1 day'),'WAU',count(distinct actor) filter(where created_at>now()-interval '7 days'),'MAU',count(distinct actor)) from product_events where event='active' and created_at>now()-interval '30 days'),
 'events',(select coalesce(json_object_agg(event,n),'{}') from (select event,count(*) n from product_events where event<>'active' group by event)t))`)
}
func activate(tx *sql.Tx, in commandInput) (string, error) {
	var plans []struct{ Name string }
	raw, err := os.ReadFile("/plans.json")
	if err != nil {
		raw, err = os.ReadFile("../web/plans.json")
	}
	if err != nil || json.Unmarshal(raw, &plans) != nil {
		return "", fiber.NewError(503, "Не удалось загрузить тарифы")
	}
	valid := false
	for _, p := range plans {
		if p.Name == in.Plan {
			valid = true
		}
	}
	if !valid || (in.Months != 1 && in.Months != 12) || !validText(strings.TrimSpace(in.Note), 200) {
		return "", bad("Укажите тариф, срок и основание")
	}
	var until time.Time
	err = tx.QueryRow("UPDATE studios SET plan=$2,paid_until=greatest(now(),trial_end,paid_until)+make_interval(months=>$3) WHERE owner=$1 RETURNING paid_until", in.Owner, in.Plan, in.Months).Scan(&until)
	return until.Format(time.RFC3339), err
}
