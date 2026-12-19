# PostgreSQL and backups

Startup applies api/schema.sql inside a transaction protected by an advisory lock. Back up before upgrading. Existing roster links become student records. The english-v1 migration replaces only seed text matching the original fingerprint. Edited tasks, deleted tasks, published snapshots and student data are preserved.

| Table | Responsibility |
|---|---|
| users, sessions, account_links | Identity, password hashes, seven-day sessions and 30-minute single-use email links |
| tutor_pages | One optional page per studio. Unique permanent slug, allowlisted JSON profile and publication flag |
| studios | Owner, time zone, lesson rate, trial, subscription and revision |
| pupils | Contacts, notes and optional account unique within each studio |
| pupil_invitations | Unique digest, issue, expiry and redemption times, composite foreign key to owner and pupil |
| lessons, lesson_history | Instants, series and previous versions |
| ledger | Integer kopecks, one lesson charge per lesson and ownership references |
| changes | Command key, request hash, response, actor and timestamp |
| product_events | Event name, time and optional account |
| roster, sets, tasks, works, attempts, media, demo_imports | Learning relationships, snapshots, submissions, object identifiers and import versions |

Payments and credits increase balance. Charges, refunds and debits reduce it. Refunds cannot exceed net payments. Credits cover earlier charges first. Cash flow uses transaction dates. Earnings use lesson dates. Forecasts include scheduled and rescheduled lessons. CSV exports use kopecks.

## Restore drill

Use PowerShell 7.4 or newer. Choose a new backup file and an unused database name. Never restore over a live database.

```powershell
docker compose -f compose.yaml exec -T db pg_dump -U vektor -Fc vektor > backup.dump
docker compose -f compose.yaml exec -T db createdb -U vektor restore_check
Get-Content -AsByteStream -Raw backup.dump | docker compose -f compose.yaml exec -T db pg_restore -U vektor --exit-on-error -d restore_check
docker compose -f compose.yaml exec -T db psql -U vektor -d restore_check -c "select count(*) from users"
```

Protect backups like live data. Back up S3 separately and verify restored images before external deployment.
