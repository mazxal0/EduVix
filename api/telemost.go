package main

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/gofiber/fiber/v2"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const conferenceURL = "https://cloud-api.yandex.net/v1/telemost-api/conferences"

func conference(ctx context.Context, endpoint, token string) (string, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", endpoint, strings.NewReader(`{"waiting_room_level":"ADMINS"}`))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "OAuth "+token)
	req.Header.Set("Content-Type", "application/json")
	client := http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var result struct {
		Link string `json:"join_url"`
	}
	if res.StatusCode/100 != 2 || json.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&result) != nil {
		return "", errors.New("meeting unavailable")
	}
	u, err := url.Parse(result.Link)
	if err != nil || u.Scheme != "https" || u.Host != "telemost.yandex.ru" || u.User != nil || !strings.HasPrefix(u.Path, "/j/") {
		return "", errors.New("invalid meeting URL")
	}
	return result.Link, nil
}

func telemost(c *fiber.Ctx) error {
	token := os.Getenv("TELEMOST_TOKEN")
	enabled := token != "" && os.Getenv("TELEMOST_TEACHER_ID") == strconv.FormatInt(current(c).ID, 10)
	if c.Method() == "GET" {
		return c.JSON(fiber.Map{"enabled": enabled})
	}
	if !enabled {
		return fiber.ErrForbidden
	}
	link, err := conference(c.UserContext(), conferenceURL, token)
	if err != nil {
		return fiber.NewError(502, "Could not create meeting")
	}
	return c.JSON(fiber.Map{"link": link})
}
