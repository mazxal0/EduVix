# EduVix API

All paths use /api. Send JSON except for media uploads. The vektor_session cookie authenticates requests. Error bodies contain error. Status 400 indicates validation failure, 401 requires login, 402 indicates expired access, 403 denies a role, 404 hides unavailable resources, 409 signals a conflict and 410 signals an invalid invitation.

## Teacher journal

GET /teacher/studio returns settings, active, pupils, lessons and ledger. GET /teacher/access returns settings and access only. POST /teacher/studio accepts action, the current settings revision and a unique key of 12–90 letters, digits, underscores or hyphens. Use UUIDs. Retry an interrupted command with the same key and identical body. Reload on revision conflicts. Ownership comes from the session.

| Action | Fields |
|---|---|
| onboard, settings | subject, rate, duration, zone, size, dayStart, dayEnd, step (15, 30 or 60) |
| pupil | name, subject, rate, duration, info, optional id, archived, future for future rates |
| lesson | pupil, local starts (YYYY-MM-DDTHH:mm), price, duration, subject, repeat (1–104), info. Updates use id and scope one, future or all |
| finish | id, info, paid and method for a new payment |
| cancel | id, scope, state (cancelled, student_cancelled or missed) |
| payment | pupil, amount, kind (payment, refund, credit or debit), method (cash, card, transfer, sbp or other), note required for adjustments |

Money uses integer kopecks. Duration ranges from 5 to 720 minutes. Info contains string values. Commands return revision and may include id or ids.

## Invitations

POST /teacher/pupils/:id/invite returns 201 with token and expires. Only an active unlinked record is eligible. A new token replaces the previous one. DELETE on the same path revokes it with 204. Journal records expose invite_until and account_name. GET /join/:token returns teacher and personal without student data.

POST /register accepts invite for students. Signed-in students POST /join/:token. The same account can retry successfully until expiry. A different existing record yields 409. Invalid or consumed invitations yield 410. Registration rolls back on conflict. POST /teacher/invite returns the general link. Use ?rotate=1 to rotate it.

## Tutor pages

GET /teacher/page returns the signed-in teacher's saved page or an empty object. PUT /teacher/page accepts slug, published and profile with name, subject, bio, offer and telegram. Only explicit profile fields are public. The first save reserves a permanent lowercase address. Conflicts return 409. DELETE /teacher/page hides the page while retaining the draft and is available after trial expiry. GET /tutors/:slug returns a published profile or 404.

## Other endpoints

- POST /register, /login, /logout, /forgot, /verify-email, /redeem. GET and PUT /me. POST /visit accepts landing_viewed or registration_started.
- GET /admin/product, /admin/stats, /admin/users. PUT /admin/users/:id. POST /admin/subscription accepts action activate, owner, revision, key, plan, months (1 or 12) and note.
- GET /works, /works/:id, /works/:id/history, /analytics. POST /works/:id/start, /works/:id/retry and /works/:id/submit.
- GET /teacher/tasks, /teacher/students, /teacher/sets. POST /teacher/tasks, /teacher/works, /teacher/media, /teacher/demo-bank and /teacher/generate. PUT and DELETE /teacher/tasks/:id. PUT /teacher/works/:id/comment or /review with attempt. PUT /teacher/:resource/:id/settings.
- GET /share/:token, POST /share/:token/claim. GET /media/:key requires participation or ownership. GET /health checks PostgreSQL.
