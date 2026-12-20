# EduVix

EduVix is a Russian and English workspace for tutors and students. Schedule lessons, track payments, build EGE practice papers and review individual attempts.

See the [launch checklist and payment design](LAUNCH.md) before processing real data or taking payments.

## Run locally

Install Docker Compose. Copy .env.example to .env only on first setup. Replace the database, storage and administrator credentials. Keep .env private.

```sh
docker compose -f compose.yaml up -d --build --wait
```

Open [EduVix](http://localhost:3001) and [Mailpit](http://localhost:18025). The API provisions an administrator when no active administrator exists. PostgreSQL and RustFS use persistent volumes. Use `docker compose -f compose.yaml down` to stop without deleting data.

## Authenticator setup

Set MFA_KEY in the private .env file to the hex encoding of 32 random bytes, for example generated with openssl rand -hex 32. Keep an encrypted backup separate from PostgreSQL and never commit the key. Replacing it without re-encrypting enrolled secrets breaks authenticator verification. Use separate keys for QA and production. Keep server time synchronized.

In Profile, enter your password and pair a TOTP app within ten minutes. Store the eight single-use recovery codes offline. Each accepted 30-second step is consumed. For immediate sign-in after enrollment, wait for a new code. Password reset keeps the second factor enabled. Replacing codes or disabling protection requires a password and a valid second factor. Other sessions are signed out. No support bypass is implemented.

## First lesson

1. Register as a teacher. Set the time zone, subject, duration and rate.
2. Add a student. A local record works without a student login. To link it, use **Students → Invite → Create link → Copy**. Copy before closing the record. Only share with the intended student. The first student to redeem the link claims the record. Replace or revoke the invitation as needed. Archiving cancels unused invitations.
3. Use the general invitation only for new students. It creates a record for an unlinked account. Names never trigger automatic merges.
4. Choose a time in Schedule. Plan up to 104 weekly lessons. Move one lesson, upcoming lessons or the entire open series. Use the lesson form on touch devices.
5. Finish a lesson to charge its price. Record partial payments, credits and refunds in Finances. Export CSV reports or download journal JSON from Settings. Press Ctrl+K or Cmd+K for quick search.

## Share a tutor page

Open Settings → Public tutor page. Choose a permanent address such as /t/alex-maths. Enter a public name, teaching subject and introduction. Optionally add lesson details and a public Telegram handle. Preview and save a private draft, then publish when ready. Anyone with the link can see published details. Unpublish hides the page while keeping the address reserved. Telegram links open a conversation without sending messages. They do not reserve a lesson or link a student.

Choose Classic, Portrait or Two columns, set an accent and reorder up to eight text sections before publishing. Open trial slots below the editor. Each slot blocks overlapping regular lessons. Visitors book in their local time without signing up. The teacher sees contact information in Settings. Guests receive a one-use cancellation link after booking. Keep the link private. Opening it does not cancel the lesson. Confirmation before the start removes the guest details and reopens the slot. Include ?utm_source=vk in campaign links. Analytics shows page views, successful bookings and conversion over 30 studio-local dates. Reloads count as views. Removing a booking does not erase historical conversion data.

## Teacher CRM

Open /teacher/crm to follow trial bookings. Confirm a booking, record attendance after its start, then select an existing pupil or create a card. Matching contacts require an explicit choice. The teacher can issue a personal invitation from the linked record. Record package sales only after receiving money. No bank transfer is initiated. Each pupil can have one open offer. The next package recorded for that pupil closes it. Conversion counts retained bookings, and sales show gross package receipts before adjustments. Withdrawing a future booking clears its notes and makes the slot available again.

## Lesson packages

Choose Record payment → Lesson package, enter the lesson count and the full price received. Completing a paid lesson uses the oldest outstanding package for this pupil. The ledger divides its remaining kopecks among unused lessons and carries the remainder forward. Free and cancelled lessons consume no units. A refund entry alone does not revoke units. Package sales are bookkeeping entries and do not initiate bank transactions.

## Assign practice

The task bank includes 30 computer science and 30 mathematics examples. Search by topic, filter by difficulty or question number and preview LaTeX and images. Short answers support alternatives on separate lines. Separate sequence fields with semicolons. Teachers grade extended responses.

In Builder, select and order up to 50 tasks, preview the paper and publish a set, mock exam or direct assignment. Set instructions, a time limit and 1–10 attempts. Choose whether solutions appear after each attempt, after the last attempt or never. The task navigator shows how many answers are filled in. Choose a number or First blank to jump to an answer. Cancel the incomplete submission prompt to review the first missing answer. Drafts are local to the current browser and attempt. Past submissions remain available. Starting a retry after a timeout records the expired attempt with zero points. Daily analytics use Moscow time and exclude provisional scores from averages.

## Optional services

Set DEEPSEEK_API_KEY on the API server and recreate the api service. DEEPSEEK_MODEL defaults to deepseek-flash. Draft generation sends subject, question number, answer format and topic to DeepSeek. Keep personal information out of prompts and review answers before saving. See [JSON mode](https://api-docs.deepseek.com/guides/json_mode/).

Local links only work on this machine. For shared access configure an HTTPS origin in SITE_URL, set COOKIE_SECURE=true and rebuild both services. Configure external SMTP with STARTTLS. Keep Mailpit private. The public homepage, features, about and FAQ pages use canonical URLs, social metadata and a sitemap. Local pages, accounts and private links are excluded from indexing.

## Verification

Docker builds run Go tests and compile the strict TypeScript app. Use a disposable Compose project and separate ports for browser tests. Tests create accounts, assignments and payments.

```sh
cd web
npm ci
npx playwright install chromium
npm test
```

Set E2E_URL to the test origin, E2E_MAIL to its Mailpit URL, E2E_ADMIN_PASSWORD to its administrator password and E2E_S3=1 for media tests. Set E2E_CHROME=1 to use installed Chrome.

## Reference

[Architecture](ARCHITECTURE.md) · [API](API.md) · [Database and backups](DATABASE.md) · [Design](DESIGN_SYSTEM.md) · [Status](DEVELOPMENT_STATUS.md) · [Roadmap](ROADMAP.md)

## Personal domains

Publish a tutor page in teacher settings. In development use /t/alex-maths. In production set SITE_URL=https://eduvix.ru and COOKIE_SECURE=true. Point the apex and wildcard DNS records at the reverse proxy only after staging. Install a certificate for eduvix.ru and *.eduvix.ru using DNS validation. Forward Host unchanged to 127.0.0.1:3001, disable shared HTML caching and keep the API private. Verify a published and an unpublished slug before switching traffic.

## Pilot pricing

Keep pricing and image quotas in web/plans.json. Rebuild web and recreate api together after changes. Prices are provisional whole ruble totals for one or twelve months. Go calculates kopecks from this catalog. The trial includes 512 MiB. Lowering a quota does not remove existing files. New uploads must fit the current quota.

## YooKassa test shop

Off by default. On an isolated local instance use a clean test database and synthetic accounts. Set YOO_TEST_ENABLED=true, YOO_TEST_SHOP_ID and YOO_TEST_SECRET from a dedicated test shop. The key must start with test_. Keep SITE_URL=http://localhost:3001 for a local return. Recreate api. Production Compose forces this off. Do not expose a local instance publicly to receive callbacks.

In teacher settings choose a term and use only provider test cards. Check payment retrieves the status. The history shows the latest 20 test orders. A configured HTTPS test receiver can accept payment.succeeded and payment.canceled at /api/sandbox/yookassa. The handler independently retrieves the provider object. Payment status never changes a real subscription, issues a receipt or transfers funds. The local simulator covers creation, confirmation, cancellation, duplicates, amount mismatch, merchant mismatch and sandbox isolation. Merchant validation, reconciliation, refunds and fiscal integration remain separate release gates.

## Production rollout

Use a fresh server-side .env with restrictive permissions, unique database, storage and administrator secrets, and a real STARTTLS mail account. Never upload local test data. Set WEB_PORT=3001. Run the following in a dedicated project directory.

```sh
docker compose -p eduvix-live -f compose.yaml -f compose.production.yaml config --quiet
docker compose -p eduvix-live -f compose.yaml -f compose.production.yaml up -d --build --wait
curl -fsS http://127.0.0.1:3001/api/health
```

Provision a renewable apex and wildcard certificate through DNS validation. Install eduvix.nginx.conf with matching certificate paths, test with nginx -t and reload. Verify HTTPS using curl --resolve for the apex and one published tutor before editing DNS. Record previous DNS values, including explicit www and IPv6 records. Keep the old deployment ready for rollback. Back up PostgreSQL and S3 before further upgrades.

## Telegram

Register a dedicated bot with BotFather. Set TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME (without @) in .env, recreate api and run one polling instance without a webhook. Teachers open Settings, connect in a private chat within ten minutes, press Start and refresh settings. Send /stop to unlink. Each booking since connection and each upcoming trial or regular lesson within 30 minutes generates a notice. No student contact details are sent.

## Languages

EduVix selects English for English browsers and Russian otherwise. The RU / EN switch stores the choice on this host for one year. Built-in exercises follow the authoring language at publication. User content stays unchanged.

## Optional Telemost integration

Set TELEMOST_TEACHER_ID to the numeric user ID of the teacher who owns the Yandex account and TELEMOST_TOKEN to that account's OAuth token in the private environment. Recreate the API container. Leave both empty to disable it. Never commit tokens. Only the configured teacher can create a room. In the lesson form, clear the existing link, create a meeting and save the lesson. Creating a room immediately calls Yandex even if the form is later cancelled. Recurring lessons share the saved URL. See https://yandex.ru/dev/yandex-360/telemost/ru/conferences/conference-create.

## Teacher campaigns

Each code belongs to one tutor. A referral URL preselects the code on the public booking form. Discounts are frozen when a slot is booked. Pausing a code stops new redemptions. Enter the full amount in the linked CRM sale and confirm the discounted price. This records a payment in the ledger without charging a card. Campaign counts exclude withdrawn bookings. Referral attribution does not trigger payouts.
