package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	_ "golang.org/x/image/webp"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

var mediaKey = regexp.MustCompile("^[a-f0-9]{48}$")

func (s server) uploadImage(c *fiber.Ctx) error {
	if s.storage == nil {
		return fiber.NewError(503, "Image storage is not configured")
	}
	header, err := c.FormFile("image")
	if err != nil || header.Size > 5<<20 {
		return fiber.NewError(400, "Choose an image up to 5 MB")
	}
	file, err := header.Open()
	if err != nil {
		return err
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, (5<<20)+1))
	if err != nil {
		return err
	}
	kind := http.DetectContentType(data)
	if kind != "image/jpeg" && kind != "image/png" && kind != "image/webp" && kind != "image/gif" {
		return fiber.NewError(400, "Supported formats include JPEG, PNG, WebP and GIF")
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 8192 || cfg.Height > 8192 || int64(cfg.Width)*int64(cfg.Height) > 16000000 {
		return bad("Invalid image or resolution too high")
	}
	key, err := publicToken()
	if err != nil {
		return err
	}
	ctx := c.UserContext()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var plan string
	if err = tx.QueryRow("SELECT coalesce(plan,'') FROM studios WHERE owner=$1 FOR UPDATE", current(c).ID).Scan(&plan); err != nil {
		return err
	}
	var used int64
	if err = tx.QueryRow("SELECT coalesce(sum(size_bytes),0) FROM media WHERE teacher_id=$1", current(c).ID).Scan(&used); err != nil {
		return err
	}
	limit, err := storageLimit(plan)
	if err != nil {
		return err
	}
	if used+int64(len(data)) > limit {
		return fiber.NewError(413, "Image quota reached")
	}
	if _, err = s.storage.PutObject(ctx, s.bucket, key, bytes.NewReader(data), int64(len(data)), minio.PutObjectOptions{ContentType: kind}); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO media(id,teacher_id,size_bytes) VALUES($1,$2,$3)", key, current(c).ID, len(data)); err != nil {
		_ = s.storage.RemoveObject(ctx, s.bucket, key, minio.RemoveObjectOptions{})
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.Status(201).JSON(fiber.Map{"id": key})
}
func (s server) getImage(c *fiber.Ctx) error {
	key := c.Params("key")
	if s.storage == nil || !mediaKey.MatchString(key) {
		return fiber.NewError(404, "Image unavailable")
	}
	u := current(c)
	var allowed bool
	err := s.db.QueryRowContext(c.UserContext(), "SELECT EXISTS(SELECT 1 FROM media WHERE id=$1 AND teacher_id=$2) OR EXISTS(SELECT 1 FROM works WHERE student_id=$2 AND (minutes=0 OR started_at IS NOT NULL) AND tasks @> jsonb_build_array(jsonb_build_object('media',jsonb_build_array($1::text))))", key, u.ID).Scan(&allowed)
	if err != nil {
		return err
	}
	if !allowed {
		return fiber.NewError(404, "Image unavailable")
	}
	object, err := s.storage.GetObject(c.UserContext(), s.bucket, key, minio.GetObjectOptions{})
	if err != nil {
		return err
	}
	info, err := object.Stat()
	if err != nil {
		object.Close()
		return fiber.NewError(404, "Image unavailable")
	}
	c.Set("Content-Type", info.ContentType)
	c.Set("X-Content-Type-Options", "nosniff")
	return c.SendStream(object, int(info.Size))
}
func initStorage() (*minio.Client, error) {
	endpoint := os.Getenv("S3_ENDPOINT")
	if endpoint == "" {
		return nil, nil
	}
	client, err := minio.New(endpoint, &minio.Options{Creds: credentials.NewStaticV4(os.Getenv("S3_ACCESS_KEY"), os.Getenv("S3_SECRET_KEY"), ""), Secure: os.Getenv("S3_SECURE") == "true", Region: os.Getenv("S3_REGION"), BucketLookup: minio.BucketLookupPath})
	if err != nil {
		return nil, err
	}
	bucket := os.Getenv("S3_BUCKET")
	if bucket == "" {
		return nil, fmt.Errorf("S3_BUCKET is required")
	}
	if os.Getenv("S3_CREATE_BUCKET") != "true" {
		return client, nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	for {
		exists, checkErr := client.BucketExists(ctx, bucket)
		if checkErr == nil {
			if exists {
				return client, nil
			}
			checkErr = client.MakeBucket(ctx, bucket, minio.MakeBucketOptions{Region: os.Getenv("S3_REGION")})
			if checkErr == nil {
				return client, nil
			}
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("S3 bucket setup: %w", checkErr)
		case <-time.After(time.Second):
		}
	}
}

func (s server) generateTask(c *fiber.Ctx) error {
	key := os.Getenv("DEEPSEEK_API_KEY")
	if key == "" {
		return fiber.NewError(503, "To enable generation, set DEEPSEEK_API_KEY")
	}
	var in struct {
		Subject, Format, Topic string
		Number                 int
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	in.Topic = strings.TrimSpace(in.Topic)
	if !subject(in.Subject) || !validFormat(in.Format) || in.Number < 1 || in.Number > 99 || !validText(in.Topic, 250) {
		return fiber.NewError(400, "Choose a topic, number and format")
	}
	model := os.Getenv("DEEPSEEK_MODEL")
	if model == "" {
		model = "deepseek-flash"
	}
	language := "English"
	if russian(c) {
		language = "Russian"
	}
	body, _ := json.Marshal(fiber.Map{"model": model, "thinking": fiber.Map{"type": "disabled"}, "max_tokens": 2400, "response_format": fiber.Map{"type": "json_object"}, "messages": []fiber.Map{
		{"role": "system", "content": "Create an original EGE practice problem in " + language + ". Return only JSON with keys title, prompt, answer, solution (strings). Use $…$ and $$…$$ for math. Make the question self-contained without external files. Verify calculations. For extended give grading criteria in solution. For short give one short answer; for sequence — separate ordered fields with semicolons."},
		{"role": "user", "content": fmt.Sprintf("Subject: %s. Number: %d. Format: %s. Topic: %s", map[string]string{"cs": "computer science", "math": "mathematics"}[in.Subject], in.Number, in.Format, in.Topic)},
	}})
	req, err := http.NewRequestWithContext(c.UserContext(), http.MethodPost, "https://api.deepseek.com/chat/completions", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	response, err := (&http.Client{Timeout: 30 * time.Second}).Do(req)
	if err != nil {
		return fiber.NewError(502, "DeepSeek is temporarily unavailable")
	}
	defer response.Body.Close()
	if response.StatusCode != 200 {
		return fiber.NewError(502, "DeepSeek rejected the request. Check settings API.")
	}
	var output struct {
		Choices []struct {
			FinishReason string `json:"finish_reason"`
			Message      struct{ Content string }
		}
	}
	if err = json.NewDecoder(io.LimitReader(response.Body, 128<<10)).Decode(&output); err != nil || len(output.Choices) == 0 || output.Choices[0].FinishReason != "stop" {
		return fiber.NewError(502, "DeepSeek returned an incomplete draft")
	}
	var t task
	if err = json.Unmarshal([]byte(output.Choices[0].Message.Content), &t); err != nil || !validText(t.Title, 100) || !validText(t.Prompt, 5000) || !validText(t.Answer, 2000) || !validText(t.Solution, 5000) {
		return fiber.NewError(502, "DeepSeek returned an invalid draft")
	}
	t.ID = 0
	t.Subject = in.Subject
	t.Number = in.Number
	t.Format = in.Format
	t.Points = 1
	t.Media = nil
	return c.JSON(t)
}
