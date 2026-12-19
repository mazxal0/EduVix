package main

import (
	"encoding/json"
	"fmt"
	"github.com/gofiber/fiber/v2"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

func (s server) botSettings(c *fiber.Ctx) error {
	id := current(c).ID
	username := strings.TrimPrefix(os.Getenv("TELEGRAM_BOT_USERNAME"), "@")
	enabled := username != "" && os.Getenv("TELEGRAM_BOT_TOKEN") != ""
	switch c.Method() {
	case "DELETE":
		_, err := s.db.Exec("DELETE FROM bot_links WHERE owner=$1", id)
		if err != nil {
			return err
		}
		return c.SendStatus(204)
	case "POST":
		if !enabled {
			return fiber.ErrServiceUnavailable
		}
		key, err := publicToken()
		if err != nil {
			return err
		}
		_, err = s.db.Exec(`INSERT INTO bot_links(owner,secret,ru) VALUES($1,$2,$3) ON CONFLICT(owner) DO UPDATE SET secret=excluded.secret,ru=excluded.ru,created=now() WHERE bot_links.chat IS NULL`, id, digest(key), russian(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"url": "https://t.me/" + username + "?start=" + key})
	}
	return s.jsonQuery(c, `SELECT json_build_object('enabled',$2::boolean,'linked',EXISTS(SELECT FROM bot_links WHERE owner=$1 AND chat IS NOT NULL))`, id, enabled)
}

type botUpdate struct {
	ID      int64 `json:"update_id"`
	Message struct {
		Text string
		Chat struct {
			Type string
			ID   int64
		}
	}
}

func botCall(endpoint string, params url.Values) ([]botUpdate, bool) {
	client := http.Client{Timeout: 12 * time.Second}
	res, err := client.PostForm(endpoint, params)
	if err != nil {
		return nil, false
	}
	defer res.Body.Close()
	var envelope struct {
		OK     bool
		Result json.RawMessage
	}
	if json.NewDecoder(res.Body).Decode(&envelope) != nil || !envelope.OK {
		return nil, false
	}
	var updates []botUpdate
	if strings.HasSuffix(endpoint, "getUpdates") && json.Unmarshal(envelope.Result, &updates) != nil {
		return nil, false
	}
	return updates, true
}
func botSend(base string, chat int64, msg string) bool {
	_, ok := botCall(base+"sendMessage", url.Values{"chat_id": {fmt.Sprint(chat)}, "text": {msg}})
	return ok
}
func (s server) telegram(base string) {
	var offset int64
	for {
		updates, _ := botCall(base+"getUpdates", url.Values{"offset": {fmt.Sprint(offset)}, "timeout": {"5"}})
		for _, u := range updates {
			offset = u.ID + 1
			m := u.Message
			if m.Chat.Type != "private" {
				continue
			}
			if m.Text == "/stop" {
				s.db.Exec("DELETE FROM bot_links WHERE chat=$1", m.Chat.ID)
				continue
			}
			key, ok := strings.CutPrefix(m.Text, "/start ")
			if !ok || len(key) != 48 {
				continue
			}
			var ru bool
			if s.db.QueryRow(`UPDATE bot_links b SET chat=$1,secret=NULL,created=now() FROM users u WHERE u.id=b.owner AND u.active AND b.secret=$2 AND b.created>now()-interval '10 minutes' RETURNING b.ru`, m.Chat.ID, digest(key)).Scan(&ru) == nil {
				botSend(base, m.Chat.ID, localMessage(ru, "Notifications enabled. /stop to disconnect."))
			}
		}
		s.sendDue(base)
		time.Sleep(5 * time.Second)
	}
}
func (s server) sendDue(base string) {
	rows, err := s.db.Query(`WITH events AS (
 SELECT owner,'booking' kind,id,starts,booked FROM trials WHERE booked IS NOT NULL
 UNION ALL SELECT owner,'trial',id,starts,NULL FROM trials WHERE booked IS NOT NULL
 UNION ALL SELECT owner,'lesson',id,starts,NULL FROM lessons WHERE state IN ('planned','moved')
 )
 SELECT b.owner,b.chat,b.ru,s.zone,e.kind,e.id,e.starts FROM events e JOIN studios s USING(owner) JOIN bot_links b USING(owner) JOIN users u ON u.id=b.owner
 WHERE b.chat IS NOT NULL AND u.active AND e.starts>now() AND (e.booked>=b.created OR (e.booked IS NULL AND e.starts<=now()+interval '30 minutes'))
 AND NOT EXISTS(SELECT FROM bot_sent x WHERE x.owner=b.owner AND x.kind=e.kind AND x.event=e.id AND x.starts=e.starts) ORDER BY e.starts LIMIT 40`)
	if err != nil {
		return
	}
	defer rows.Close()
	for rows.Next() {
		var owner, chat, id int64
		var ru bool
		var zone, kind string
		var starts time.Time
		if rows.Scan(&owner, &chat, &ru, &zone, &kind, &id, &starts) != nil {
			return
		}
		loc, err := time.LoadLocation(zone)
		if err != nil {
			continue
		}
		title := map[string]string{"booking": "New trial booking", "trial": "Trial starts soon", "lesson": "Lesson starts soon"}[kind]
		if botSend(base, chat, localMessage(ru, title)+" · "+starts.In(loc).Format("02.01 15:04")+" "+zone) {
			s.db.Exec("INSERT INTO bot_sent VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", owner, kind, id, starts)
		}
	}
}
