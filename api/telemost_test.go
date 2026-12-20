package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestTelemost(t *testing.T) {
	for _, link := range []string{"https://telemost.yandex.ru/j/1234", "https://example.test/j/123", ""} {
		ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "POST" || r.Header.Get("Authorization") != "OAuth fake" {
				t.Error("wrong request")
			}
			fmt.Fprintf(w, `{"join_url":%q}`, link)
		}))
		got, err := conference(context.Background(), ts.URL, "fake")
		ts.Close()
		if link == "https://telemost.yandex.ru/j/1234" {
			if err != nil || got != link {
				t.Fatal(err)
			}
		} else if err == nil {
			t.Fatal("unexpected link")
		}
	}
}
