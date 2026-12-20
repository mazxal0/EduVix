package main

import (
	"github.com/gofiber/fiber/v2"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestProductionCookie(t *testing.T) {
	a := fiber.New()
	s := server{secure: true}
	a.Get("/", func(c *fiber.Ctx) error { s.cookie(c, "test", 604800); return c.SendStatus(204) })
	r, e := a.Test(httptest.NewRequest("GET", "/", nil))
	if e != nil {
		t.Fatal(e)
	}
	defer r.Body.Close()
	c := r.Cookies()[0]
	if c.Name != "__Host-vektor_session" || !c.HttpOnly || !c.Secure || c.Domain != "" || c.Path != "/" || !strings.Contains(strings.ToLower(c.Raw), "samesite=lax") {
		t.Fatal("session cookie attributes")
	}
}
