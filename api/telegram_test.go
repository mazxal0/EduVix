package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
)

func TestTelegramProtocol(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/getUpdates" {
			fmt.Fprint(w, `{"ok":true,"result":[{"update_id":5,"message":{"chat":{"type":"private","id":123},"text":"/stop"}}]}`)
			return
		}
		if r.FormValue("chat_id") != "123" || r.FormValue("text") != "hello" {
			t.Error("wrong notification")
		}
		fmt.Fprint(w, `{"ok":true,"result":{"message_id":123}}`)
	}))
	defer server.Close()
	updates, ok := botCall(server.URL+"/getUpdates", url.Values{})
	if !ok || len(updates) != 1 || updates[0].ID != 5 || updates[0].Message.Chat.ID != 123 || !botSend(server.URL+"/", 123, "hello") {
		t.Fatal("bot protocol")
	}
}
