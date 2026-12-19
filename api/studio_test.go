package main

import (
	"testing"
	"time"
)

func TestLocalWeeks(t *testing.T) {
	zone, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		t.Fatal(err)
	}
	start := time.Date(2026, 3, 22, 10, 15, 0, 0, zone)
	slots, err := weekly(start, 3)
	if err != nil || len(slots) != 3 || slots[1].Hour() != 10 || slots[1].Minute() != 15 || slots[1].Sub(start) != 167*time.Hour {
		t.Fatal("wall time drift", slots, err)
	}
	if _, err = weekly(start, 105); err == nil {
		t.Fatal("too many repeats")
	}
	if _, err = weekly(time.Date(2026, 3, 22, 2, 30, 0, 0, zone), 2); err == nil {
		t.Fatal("nonexistent hour")
	}
}
func TestPasswordMigration(t *testing.T) {
	h, e := passwordHash("very-long-example")
	if e != nil || !passwordOK(string(h), "very-long-example") || passwordOK(string(h), "not-the-password") {
		t.Fatal("argon2id")
	}
}
