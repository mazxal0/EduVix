package main

import (
	"encoding/json"
	"errors"
	"regexp"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5/pgconn"
)

// Never expose the account or journal models through a public response.
type pageSection struct {
	Heading string `json:"heading"`
	Text    string `json:"text"`
}
type tutorProfile struct {
	Layout   string        `json:"layout,omitempty"`
	Accent   string        `json:"accent,omitempty"`
	Sections []pageSection `json:"sections,omitempty"`
	Name     string        `json:"name"`
	Subject  string        `json:"subject"`
	Bio      string        `json:"bio"`
	Offer    string        `json:"offer"`
	Telegram string        `json:"telegram"`
}

var tutorSlug = regexp.MustCompile("^[a-z][a-z0-9-]{1,30}[a-z0-9]$")
var telegramHandle = regexp.MustCompile("^[a-zA-Z][a-zA-Z0-9_]{4,31}$")

func (s server) publicTutor(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT p.profile FROM tutor_pages p JOIN users u ON u.id=p.owner
 WHERE p.slug=$1 AND p.published AND u.active AND u.role='teacher'`, c.Params("slug"))
}

func (s server) tutorPage(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT coalesce((SELECT json_build_object('slug',slug,'published',published,'profile',profile)
 FROM tutor_pages WHERE owner=$1),'{}'::json)`, current(c).ID)
}

func (s server) saveTutor(c *fiber.Ctx) error {
	var in struct {
		Slug        string
		Published   bool
		Publication string
		Profile     tutorProfile
	}
	if err := decode(c, &in); err != nil {
		return err
	}
	if in.Published && in.Publication != legalEdition {
		return legalError()
	}
	in.Slug = strings.ToLower(strings.TrimSpace(in.Slug))
	if !tutorSlug.MatchString(in.Slug) || strings.Contains(" www admin api mail app cdn smtp support static auth ", " "+in.Slug+" ") {
		return fiber.NewError(400, "Use 3–32 letters, numbers or hyphens. Start with a letter and end with a letter or number.")
	}
	p := &in.Profile
	p.Name = strings.TrimSpace(p.Name)
	p.Subject = strings.TrimSpace(p.Subject)
	p.Bio = strings.TrimSpace(p.Bio)
	p.Offer = strings.TrimSpace(p.Offer)
	p.Telegram = strings.TrimPrefix(strings.TrimSpace(p.Telegram), "@")
	if !validText(p.Name, 80) || !validText(p.Subject, 100) || !validText(p.Bio, 1200) || len([]rune(p.Offer)) > 140 {
		return fiber.NewError(400, "Check the public name, subject, introduction and lesson details.")
	}
	if p.Telegram != "" && !telegramHandle.MatchString(p.Telegram) {
		return fiber.NewError(400, "Enter a Telegram username without a URL.")
	}
	if (p.Layout != "" && p.Layout != "center" && p.Layout != "column") || (p.Accent != "" && !regexp.MustCompile("^#[a-fA-F0-9]{6}$").MatchString(p.Accent)) || len(p.Sections) > 8 {
		return bad("Check page design")
	}
	for _, block := range p.Sections {
		if !validText(block.Heading, 90) || !validText(block.Text, 1500) {
			return bad("Check page sections")
		}
	}
	body, err := json.Marshal(p)
	if err != nil {
		return err
	}
	res, err := s.db.ExecContext(c.UserContext(), `INSERT INTO tutor_pages(owner,slug,profile,published,publication_version,publication_at)
 VALUES($1,$2,$3::jsonb,$4,CASE WHEN $4 THEN $5 END,CASE WHEN $4 THEN now() END) ON CONFLICT(owner) DO UPDATE SET profile=excluded.profile,published=excluded.published,publication_version=excluded.publication_version,publication_at=excluded.publication_at,withdrawn_at=CASE WHEN excluded.published THEN NULL ELSE now() END
 WHERE tutor_pages.slug=excluded.slug`, current(c).ID, in.Slug, string(body), in.Published, in.Publication)
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" {
		return fiber.NewError(409, "That address is taken. Choose another.")
	}
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return fiber.NewError(409, "Your page already has a permanent address. Reload settings.")
	}
	return s.tutorPage(c)
}

// A teacher must be able to withdraw public details even after a trial ends.
func (s server) hideTutor(c *fiber.Ctx) error {
	_, err := s.db.ExecContext(c.UserContext(), "UPDATE tutor_pages SET published=false,withdrawn_at=now() WHERE owner=$1", current(c).ID)
	if err != nil {
		return err
	}
	return c.SendStatus(204)
}
