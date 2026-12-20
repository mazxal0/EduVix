package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestVideoProviders(t *testing.T) {
	for _, p := range []string{"vk", "zoom"} {
		for _, valid := range []bool{true, false} {
			ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				host := "example.test"
				if valid {
					host = map[string]string{"vk": "vk.com", "zoom": "us02web.zoom.us"}[p]
				}
				if p == "vk" {
					if r.FormValue("access_token") != "fake" {
						t.Error("form")
					}
					fmt.Fprintf(w, `{"response":{"join_link":"https://%s/call/123"}}`, host)
				} else {
					if r.Header.Get("Authorization") != "Bearer fake" {
						t.Error("auth")
					}
					fmt.Fprintf(w, `{"join_url":"https://%s/j/123","start_url":"private"}`, host)
				}
			}))
			link, err := meeting(context.Background(), p, ts.URL, "fake")
			ts.Close()
			if (err == nil) != valid || link == "private" {
				t.Fatal(p, err)
			}
		}
	}
}
