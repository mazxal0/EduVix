package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
)

type transportFunc func(*http.Request) (*http.Response, error)

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestDeepSeekDraft(t *testing.T) {
	t.Setenv("DEEPSEEK_API_KEY", "test-key")
	t.Setenv("DEEPSEEK_MODEL", "deepseek-flash")
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	http.DefaultTransport = transportFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.String() != "https://api.deepseek.com/chat/completions" || r.Header.Get("Authorization") != "Bearer test-key" {
			t.Errorf("unexpected DeepSeek request: %s", r.URL)
		}
		var request struct {
			Model          string
			ResponseFormat map[string]string `json:"response_format"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil || request.Model != "deepseek-flash" || request.ResponseFormat["type"] != "json_object" {
			t.Errorf("wrong request format: %+v, %v", request, err)
		}
		return &http.Response{StatusCode: 200, Header: make(http.Header), Body: io.NopCloser(strings.NewReader("{\"choices\":[{\"finish_reason\":\"stop\",\"message\":{\"content\":\"{\\\"title\\\":\\\"Степень\\\",\\\"prompt\\\":\\\"Найдите $2^2$.\\\",\\\"answer\\\":\\\"4\\\",\\\"solution\\\":\\\"$2^2=4$\\\",\\\"id\\\":99,\\\"media\\\":[\\\"unsafe\\\"]}\"}}]}"))}, nil
	})
	app := fiber.New()
	app.Post("/", server{}.generateTask)
	request := httptest.NewRequest(http.MethodPost, "/", strings.NewReader("{\"subject\":\"math\",\"number\":7,\"format\":\"short\",\"topic\":\"степени\"}"))
	response, err := app.Test(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	var result task
	if err = json.NewDecoder(response.Body).Decode(&result); err != nil || response.StatusCode != 200 || result.ID != 0 || len(result.Media) != 0 || result.Number != 7 || result.Subject != "math" || result.Answer != "4" {
		t.Fatalf("unexpected draft: %+v, status=%d, err=%v", result, response.StatusCode, err)
	}
}
