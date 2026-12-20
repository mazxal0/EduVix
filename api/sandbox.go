package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/gofiber/fiber/v2"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// Sandbox lives in a separate table and never writes to studios or the lesson ledger.
type sandboxShop struct{ shop, key, endpoint, returnURL string }

func configuredShop() *sandboxShop {
	id, key, site := os.Getenv("YOO_TEST_SHOP_ID"), os.Getenv("YOO_TEST_SECRET"), os.Getenv("SITE_URL")
	if parseID(id) <= 0 || !strings.HasPrefix(key, "test_") || len(key) < 16 || os.Getenv("YOO_TEST_ENABLED") != "true" || os.Getenv("COOKIE_SECURE") == "true" || site == "https://eduvix.ru" {
		return nil
	}
	u, err := url.Parse(site)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || u.Path != "" || (u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
		return nil
	}
	return &sandboxShop{id, key, "https://api.yookassa.ru/v3/payments", site + "/teacher/settings"}
}

type testPayment struct {
	ID, Status string
	Test       bool
	Paid       bool
	Metadata   struct{ Order string }
	Amount     struct{ Value, Currency string }
	Recipient  struct {
		Account string `json:"account_id"`
	}
	Confirmation struct {
		URL string `json:"confirmation_url"`
	}
}
type testOrder struct {
	ID, Plan, Payment string
	Owner, Amount     int64
	Months            int
}

func (o testOrder) rubles() string { return fmt.Sprintf("%d.%02d", o.Amount/100, o.Amount%100) }
func (b *sandboxShop) payment(ctx context.Context, o testOrder) (testPayment, error) {
	var p testPayment
	method, target := http.MethodGet, b.endpoint+"/"+url.PathEscape(o.Payment)
	var body []byte
	if o.Payment == "" {
		method, target = http.MethodPost, b.endpoint
		body, _ = json.Marshal(fiber.Map{"amount": fiber.Map{"value": o.rubles(), "currency": "RUB"}, "capture": true, "description": fmt.Sprintf("EduVix TEST %s / %d", o.Plan, o.Months), "metadata": fiber.Map{"order": o.ID}, "confirmation": fiber.Map{"type": "redirect", "return_url": b.returnURL}})
	}
	req, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(body))
	if err != nil {
		return p, err
	}
	req.SetBasicAuth(b.shop, b.key)
	if method == "POST" {
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Idempotence-Key", o.ID)
	}
	client := http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	fail := fiber.NewError(502, "Could not verify the test payment")
	if err != nil {
		return p, fail
	}
	defer res.Body.Close()
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&p) != nil {
		return p, fail
	}
	if !p.Test || p.ID == "" || p.Recipient.Account != b.shop || p.Metadata.Order != o.ID || p.Amount.Currency != "RUB" || p.Amount.Value != o.rubles() || (o.Payment != "" && p.ID != o.Payment) {
		return p, fail
	}
	switch p.Status {
	case "pending":
		if method == "POST" {
			u, e := url.Parse(p.Confirmation.URL)
			if e != nil || u.Scheme != "https" || u.User != nil || (u.Host != "yoomoney.ru" && u.Host != "yookassa.ru") {
				return p, fail
			}
		}
	case "succeeded":
		if !p.Paid {
			return p, fail
		}
	case "canceled":
	default:
		return p, fail
	}
	return p, nil
}
func (s server) sandboxHistory(c *fiber.Ctx) error {
	if s.sandbox == nil {
		return c.JSON(fiber.Map{"enabled": false})
	}
	return s.jsonQuery(c, `SELECT json_build_object('enabled',true,'orders',coalesce(json_agg(t),'[]')) FROM (SELECT id,plan,months,amount,status,created_at FROM test_orders WHERE owner=$1 AND shop=$2 ORDER BY created_at DESC LIMIT 20)t`, current(c).ID, s.sandbox.shop)
}
func (s server) createSandbox(c *fiber.Ctx) error {
	if s.sandbox == nil {
		return fiber.ErrNotFound
	}
	var in struct {
		Plan, Key string
		Months    int
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if !requestKey.MatchString(in.Key) {
		return bad("Missing operation key")
	}
	list, err := plans()
	if err != nil {
		return err
	}
	amount, err := quote(list, in.Plan, in.Months)
	if err != nil {
		return err
	}
	o := testOrder{Plan: in.Plan, Owner: current(c).ID, Months: in.Months, Amount: amount}
	id, err := publicToken()
	if err != nil {
		return err
	}
	var status string
	err = s.db.QueryRowContext(c.UserContext(), `INSERT INTO test_orders(id,owner,request,plan,months,amount,shop) VALUES($1,$2,$3,$4,$5,$6,$7)
 ON CONFLICT(owner,request) DO UPDATE SET request=excluded.request WHERE test_orders.plan=excluded.plan AND test_orders.months=excluded.months AND test_orders.amount=excluded.amount AND test_orders.shop=excluded.shop AND test_orders.created_at>now()-interval '23 hours' RETURNING id,status`, id, o.Owner, in.Key, in.Plan, in.Months, amount, s.sandbox.shop).Scan(&o.ID, &status)
	if errors.Is(err, sql.ErrNoRows) {
		return stale()
	}
	if err != nil {
		return err
	}
	if status == "succeeded" || status == "canceled" {
		return c.JSON(fiber.Map{"status": status})
	}
	return s.refreshTest(c, o, false)
}
func (s server) refreshTest(c *fiber.Ctx, o testOrder, notice bool) error {
	p, err := s.sandbox.payment(c.UserContext(), o)
	if err != nil {
		return err
	}
	var status string
	err = s.db.QueryRowContext(c.UserContext(), `UPDATE test_orders SET payment=$2,status=CASE WHEN status IN ('succeeded','canceled') THEN status ELSE $3 END WHERE id=$1 AND (payment IS NULL OR payment=$2) RETURNING status`, o.ID, p.ID, p.Status).Scan(&status)
	if err != nil {
		return err
	}
	if notice {
		return c.SendStatus(200)
	}
	out := fiber.Map{"status": status}
	if status == "pending" && o.Payment == "" {
		out["url"] = p.Confirmation.URL
	}
	return c.JSON(out)
}
func (s server) checkSandbox(c *fiber.Ctx) error {
	if s.sandbox == nil {
		return fiber.ErrNotFound
	}
	var o testOrder
	err := s.db.QueryRowContext(c.UserContext(), "SELECT id,amount,payment FROM test_orders WHERE id=$1 AND owner=$2 AND shop=$3 AND payment IS NOT NULL", c.Params("id"), current(c).ID, s.sandbox.shop).Scan(&o.ID, &o.Amount, &o.Payment)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	return s.refreshTest(c, o, false)
}
func (s server) sandboxNotice(c *fiber.Ctx) error {
	if s.sandbox == nil {
		return fiber.ErrNotFound
	}
	var n struct {
		Event  string
		Object struct{ ID string }
	}
	if err := decode(c, &n); err != nil {
		return err
	}
	if n.Event != "payment.succeeded" && n.Event != "payment.canceled" {
		return fiber.ErrBadRequest
	}
	var o testOrder
	err := s.db.QueryRowContext(c.UserContext(), "SELECT id,amount,payment FROM test_orders WHERE payment=$1 AND shop=$2", n.Object.ID, s.sandbox.shop).Scan(&o.ID, &o.Amount, &o.Payment)
	if errors.Is(err, sql.ErrNoRows) {
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	return s.refreshTest(c, o, true)
}
