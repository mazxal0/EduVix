# EduVix architecture

The system is a modular monolith with a Next.js App Router frontend and a Go Fiber API. Historical Vector identifiers remain in cookies and Docker volumes for compatibility.

## Boundaries

- Next.js renders public pages and proxies /api inside Compose. The proxy checks Origin for writes. Sessions use HttpOnly SameSite=Lax cookies. Enable secure cookies with HTTPS. New passwords use Argon2id and existing bcrypt hashes upgrade on login. Reset tokens travel in URL fragments.
- main.go, access.go and mail.go handle identity, trial access, email and manual subscriptions. The API reads the same plans.json as the pricing page.
- studio.go dispatches journal commands in transactions. Revision checks detect stale writes and command keys prevent duplicate operations. lessons.go schedules in studio time and preserves local time across daylight saving changes.
- invitations.go serialises joins per studio and locks the target record. A single transaction updates pupils, pupil_invitations and roster. Registration uses the same operation. The personal token is returned once and only its digest is stored.
- works.go, sharing.go and settings.go handle immutable assignment snapshots, attempts, grading and feedback. demo.go seeds tasks and upgrades unchanged seed text. media_ai.go integrates private RustFS objects and optional DeepSeek drafts.
- studio.tsx coordinates page state. studio-forms.tsx, reports.tsx and calendar.tsx own separate views. The browser stores theme preferences and local drafts. PostgreSQL owns shared data.

## Public tutor pages

The tutor module in api/tutor.go persists a separate public profile with a unique, permanent slug. Publication is explicit. The public query requires an active teacher and reads only the allowlisted profile. The server-rendered /t/[slug] route bypasses response caching and uses the same TutorCard as the settings preview. Withdrawal remains available after subscription expiry. Contact links do not grant student access.

## Scaling and metrics

The teacher journal loads as a unit. Measure payloads before moving to paginated reads and server aggregates. DAU, WAU and MAU count distinct accounts with active events in rolling 1, 7 and 30 day windows. The session endpoint records daily activity. Public views include repeat visits. Subscription audit entries remain separate from product metrics.
