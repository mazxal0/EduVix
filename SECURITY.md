# EduVix defensive review

Scope — local application source, dependency advisories, Compose and Nginx configuration, isolated browser and API regression tests. No production testing or access to real customer records. This is not a certification.

## Applied controls

- Upgraded the dependencies reported by govulncheck (GO-2026-6888, GO-2026-6629, GO-2026-5970, GO-2026-5004). Repeat npm audit, go vet ./..., go test ./... and govulncheck ./... when dependencies or the Go toolchain change.
- Production uses a Secure, HttpOnly, SameSite=Lax host-only session with the __Host- prefix. Deploy API and web together. Existing production sessions using the old name require a fresh sign-in. Account changes invalidate access and bot links. Users can close other sessions from Profile.
- Nginx overwrites the dedicated client IP header. Only enable this configuration when Nginx directly receives traffic, Next binds to loopback and Fiber is private. For a CDN configure explicit trusted proxy addresses first. Keep SITE_URL=https://eduvix.ru and COOKIE_SECURE=true together.
- Login limits apply by source and normalized email. Counters live in a single API process. Use a shared limiter before horizontal scaling.
- Next sets a per-request production script nonce, frame restrictions and no-referrer. The proxy limits request bytes while reading, forwards only the session cookie and refuses redirects. Do not cache HTML between requests.
- Image admission validates format metadata and dimensions. Limit 5 MiB per file, 16 million pixels and 512 MiB for trial and Early Adopter, 1024 MiB for Standard and 2048 MiB for Pro. Historical objects count as 5 MiB each pending inventory. Metadata validation does not scan files for malware.
- Release secrets belong outside Git and build contexts. Use at least 16 bytes for production bootstrap secrets. Rotate previously shared Telegram credentials before enabling the worker.

## Account lifecycle

Profile shows the current session, device families inferred from the browser and up to 30 recent events. The log does not store raw user agent strings or IPs. The display limit is not a deletion schedule. Confirm retention before production. Login and enrollment use TOTP and single-use recovery codes when enabled. Never collect authenticator keys or recovery codes in support tickets.

Account closure requires the password and, when enabled, a second factor. A closed account is not restorable from the admin UI. It loses credentials, sessions, invitations, public content, trial slots and chat links. The former email can be registered as a fresh account. The public slug remains reserved. Shared assignments, submitted work, tutor-owned pupil records, files, accounting data and backups may persist. This action is not a complete data erasure process. Handle additional deletion requests with an operator review of record ownership and retention.

## Release gates still requiring an operator

Review LAUNCH.md. Test certificate renewal, DNS, Nginx syntax, firewall, private storage, alerting, mail delivery, off-site restoration and account recovery on the target host. Establish privileged MFA, access reviews, incident contacts, retention and deletion procedures. Do not assume those actions have occurred based on local tests. Browser drafts may remain after session expiry or a closed tab. Sign out on shared devices. Redact logs, including proxy error logs. Avoid customer data in third-party tools.
