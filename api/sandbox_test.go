package main

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSandboxVerification(t *testing.T) {
	for _, mode := range []string{"create", "confirm", "wrongAmount", "live", "wrongMerchant", "wrongID", "cancel", "unpaid"} {
		t.Run(mode, func(t *testing.T) {
			ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				user, key, ok := r.BasicAuth()
				if !ok || user != "123" || key != "test_secret" {
					t.Error("bad credentials")
				}
				if mode == "create" {
					data, _ := io.ReadAll(r.Body)
					if r.Header.Get("Idempotence-Key") != "order" || !strings.Contains(string(data), "399.00") || r.Method != "POST" {
						t.Error("bad request")
					}
				} else if r.URL.Path != "/pay" || r.Method != "GET" {
					t.Error("bad lookup")
				}
				payload := `{"test":true,"id":"pay","metadata":{"order":"order"},"status":"succeeded","paid":true,"recipient":{"account_id":"123"},"amount":{"value":"399.00","currency":"RUB"},"confirmation":{"confirmation_url":"https://yoomoney.ru/pay"}}`
				switch mode {
				case "create":
					payload = strings.Replace(payload, "succeeded", "pending", 1)
				case "cancel":
					payload = strings.Replace(payload, "succeeded", "canceled", 1)
				case "wrongAmount":
					payload = strings.Replace(payload, "399.00", "1.00", 1)
				case "wrongMerchant":
					payload = strings.Replace(payload, "123", "124", 1)
				case "wrongID":
					payload = strings.Replace(payload, "pay", "other", 1)
				case "live":
					payload = strings.Replace(payload, "true", "false", 1)
				case "unpaid":
					payload = strings.Replace(payload, `"paid":true`, `"paid":false`, 1)
				}
				fmt.Fprint(w, payload)
			}))
			defer ts.Close()
			b := sandboxShop{"123", "test_secret", ts.URL, "https://example.test"}
			o := testOrder{ID: "order", Amount: 39900, Payment: "pay"}
			if mode == "create" {
				o.Payment = ""
			}
			_, err := b.payment(context.Background(), o)
			if (err == nil) != (mode == "create" || mode == "confirm" || mode == "cancel") {
				t.Fatal(mode, err)
			}
		})
	}
}
func TestSandboxClosed(t *testing.T) {
	t.Setenv("YOO_TEST_ENABLED", "true")
	t.Setenv("YOO_TEST_SHOP_ID", "123")
	t.Setenv("SITE_URL", "http://localhost:3001")
	t.Setenv("COOKIE_SECURE", "false")
	t.Setenv("YOO_TEST_SECRET", "live_example_only")
	if configuredShop() != nil {
		t.Fatal("accepted live key")
	}
	t.Setenv("YOO_TEST_SECRET", "test_example_only")
	if configuredShop() == nil {
		t.Fatal("test not enabled")
	}
	t.Setenv("COOKIE_SECURE", "true")
	if configuredShop() != nil {
		t.Fatal("sandbox in production")
	}
}
