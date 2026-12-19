package main

import (
	"github.com/gofiber/fiber/v2"
	"regexp"
)

var channel = regexp.MustCompile(`^[\pL\pN_. -]{1,60}$`)

func source(s string) string {
	if channel.MatchString(s) {
		return s
	}
	return ""
}
func (s server) trackView(c *fiber.Ctx) error {
	var in struct{ Source string }
	if err := decode(c, &in); err != nil {
		return err
	}
	_, err := s.db.ExecContext(c.UserContext(), `INSERT INTO traffic(owner,source) SELECT owner,$2 FROM tutor_pages JOIN users ON users.id=owner WHERE published AND active AND slug=$1`, c.Params("slug"), source(in.Source))
	if err != nil {
		return err
	}
	return c.SendStatus(204)
}
func (s server) traffic(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT coalesce(json_agg(r),'[]') FROM (
 SELECT (at_time AT TIME ZONE zone)::date AS day,source,count(*) FILTER(WHERE NOT booked) views,count(*) FILTER(WHERE booked) bookings FROM traffic JOIN studios USING(owner)
 WHERE owner=$1 AND at_time>=now()-interval '31 days' AND (at_time AT TIME ZONE zone)::date >= (now() AT TIME ZONE zone)::date-29
 GROUP BY 1,2 ORDER BY 1 DESC,2) r`, current(c).ID)
}
