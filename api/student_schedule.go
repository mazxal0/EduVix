package main

import "github.com/gofiber/fiber/v2"

func (s server) studentSchedule(c *fiber.Ctx) error {
	return s.jsonQuery(c, `SELECT coalesce(json_agg(t ORDER BY t.teacher),'[]') FROM (
 SELECT u.name teacher, p.subject,
 (SELECT coalesce(sum(left_count),0) FROM packs WHERE owner=p.owner AND pupil=p.id) remaining,
 (SELECT coalesce(json_agg(a ORDER BY a.starts),'[]') FROM (
 SELECT id,starts,duration,subject,CASE WHEN info->>'link' LIKE 'https://%' THEN info->>'link' END link
 FROM lessons WHERE owner=p.owner AND pupil=p.id AND state IN ('planned','moved')
 AND starts + duration * interval '1 minute' > now() ORDER BY starts LIMIT 10
 ) a) lessons
 FROM pupils p JOIN users u ON u.id=p.owner AND u.active
 WHERE p.account=$1 AND NOT p.archived)t`, current(c).ID)
}
