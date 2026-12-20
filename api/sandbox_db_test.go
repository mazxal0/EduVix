package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"github.com/gofiber/fiber/v2"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestSandboxDB(t *testing.T) {
	if os.Getenv("EDUVIX_ISOLATED_DB") != "yes" {
		t.Skip("requires isolated QA database")
	}
	db, err := sql.Open("pgx", "host=db user=vektor dbname=vektor sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	var owner int64
	if err = db.QueryRow("SELECT owner FROM studios WHERE paid_until IS NULL LIMIT 1").Scan(&owner); err != nil {
		t.Fatal(err)
	}
	key, err := publicToken()
	if err != nil {
		t.Fatal(err)
	}
	var order string
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		status := "succeeded"
		if r.Method == "POST" {
			order = r.Header.Get("Idempotence-Key")
			status = "pending"
		}
		fmt.Fprintf(w, `{"id":"%s","test":true,"status":"%s","paid":true,"metadata":{"order":"%s"},"amount":{"value":"399.00","currency":"RUB"},"recipient":{"account_id":"123"},"confirmation":{"confirmation_url":"https://yoomoney.ru/pay"}}`, key, status, order)
	}))
	defer provider.Close()
	s := server{db: db, sandbox: &sandboxShop{"123", "test_key", provider.URL, "http://localhost:3001/teacher/settings"}}
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error { c.Locals("user", user{ID: owner}); return c.Next() })
	app.Post("/create", s.createSandbox)
	app.Post("/notice", s.sandboxNotice)
	app.Get("/history", s.sandboxHistory)
	send := func(route, body string) {
		r := httptest.NewRequest("POST", route, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		res, e := app.Test(r, 5000)
		if e != nil {
			t.Fatal(e)
		}
		defer res.Body.Close()
		if res.StatusCode != 200 {
			t.Fatal(route, res.StatusCode)
		}
	}
	for i := 0; i < 2; i++ {
		send("/create", fmt.Sprintf(`{"plan":"Standard","months":1,"key":"%s","amount":1}`, key))
	}
	for i := 0; i < 2; i++ {
		send("/notice", fmt.Sprintf(`{"event":"payment.succeeded","object":{"id":"%s"}}`, key))
	}
	res, e := app.Test(httptest.NewRequest("GET", "/history", nil))
	if e != nil {
		t.Fatal(e)
	}
	defer res.Body.Close()
	var out struct {
		Orders []struct {
			Status string
			Amount int64
			ID     string
		}
	}
	if json.NewDecoder(res.Body).Decode(&out) != nil || len(out.Orders) == 0 || out.Orders[0].ID != order || out.Orders[0].Status != "succeeded" || out.Orders[0].Amount != 39900 {
		t.Fatal("history mismatch")
	}
	var count int
	if err = db.QueryRow("SELECT count(*) FROM test_orders t JOIN studios USING(owner) WHERE request=$1 AND paid_until IS NULL", key).Scan(&count); err != nil || count != 1 {
		t.Fatal("duplicate order or production entitlement changed", err)
	}
}
