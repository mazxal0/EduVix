package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"github.com/gofiber/fiber/v2"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

var meetingURLs = map[string]string{"telemost": conferenceURL, "vk": "https://api.vk.com/method/calls.start", "zoom": "https://api.zoom.us/v2/users/me/meetings"}

func meeting(ctx context.Context, provider, endpoint, token string) (string, error) {
	if provider == "telemost" {
		return conference(ctx, endpoint, token)
	}
	body := `{"type":3,"topic":"EduVix","settings":{"waiting_room":true}}`
	if provider == "vk" {
		body = url.Values{"v": {"5.199"}, "access_token": {token}}.Encode()
	}
	req, err := http.NewRequestWithContext(ctx, "POST", endpoint, strings.NewReader(body))
	if err != nil {
		return "", err
	}
	if provider == "vk" {
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	} else {
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Content-Type", "application/json")
	}
	client := http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var out struct {
		Join     string `json:"join_url"`
		Response struct {
			Link string `json:"join_link"`
		}
	}
	if res.StatusCode/100 != 2 || json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&out) != nil {
		return "", fiber.ErrBadGateway
	}
	if provider == "vk" {
		out.Join = out.Response.Link
	}
	u, err := url.Parse(out.Join)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Port() != "" || len(u.Path) < 2 {
		return "", fiber.ErrBadGateway
	}
	host := u.Hostname()
	if provider == "vk" && (host == "vk.com" || host == "vk.ru" || host == "calls.vk.com" || host == "calls.vk.ru") || provider == "zoom" && (host == "zoom.us" || strings.HasSuffix(host, ".zoom.us")) && strings.HasPrefix(u.Path, "/j/") {
		return out.Join, nil
	}
	return "", fiber.ErrBadGateway
}
func (s server) video(c *fiber.Ctx) error {
	id := current(c).ID
	if c.Method() == "GET" {
		return s.list(c, "SELECT provider FROM video_keys WHERE owner=$1 ORDER BY provider", id)
	}
	provider := c.Params("provider")
	endpoint, ok := meetingURLs[provider]
	if !ok {
		return fiber.ErrNotFound
	}
	ctx := c.UserContext()
	if c.Method() == "DELETE" {
		_, err := s.db.ExecContext(ctx, "DELETE FROM video_keys WHERE owner=$1 AND provider=$2", id, provider)
		if err != nil {
			return err
		}
		return c.SendStatus(204)
	}
	key, err := mfaCipher()
	if err != nil {
		return err
	}
	aad := []byte(fmt.Sprintf("video:%d:%s", id, provider))
	if c.Method() == "PUT" {
		var in struct{ Token string }
		if err = decode(c, &in); err != nil {
			return err
		}
		token := strings.TrimSpace(in.Token)
		if len(token) < 10 || len(token) > 8192 || strings.ContainsAny(token, " \r\n\t") {
			return bad("Invalid access token")
		}
		_, err = s.db.ExecContext(ctx, "INSERT INTO video_keys(owner,provider,secret) VALUES($1,$2,$3) ON CONFLICT(owner,provider) DO UPDATE SET secret=excluded.secret", id, provider, key.Seal(nil, nil, []byte(token), aad))
		if err != nil {
			return err
		}
		return c.SendStatus(204)
	}
	var secret []byte
	err = s.db.QueryRowContext(ctx, "SELECT secret FROM video_keys WHERE owner=$1 AND provider=$2", id, provider).Scan(&secret)
	if err == sql.ErrNoRows {
		return fiber.ErrNotFound
	}
	if err != nil {
		return err
	}
	token, err := key.Open(nil, nil, secret, aad)
	if err != nil {
		return fiber.ErrServiceUnavailable
	}
	link, err := meeting(ctx, provider, endpoint, string(token))
	if err != nil {
		return fiber.NewError(502, "Could not create meeting")
	}
	return c.JSON(fiber.Map{"link": link})
}
