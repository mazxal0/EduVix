# EduVix development status

## Local release

Next.js, Go Fiber, PostgreSQL, RustFS and Mailpit run through Compose. Local web and mail ports default to 3001 and 18025. The application includes teacher scheduling and finance, personal invitations, exam creation, student attempts, daily analytics and manual subscription administration.

## English release

The UI, email, API messages, SEO, social preview, documentation and 60 seed tasks use English. Existing personal content and assignment snapshots keep the original language. English changes display conventions only. Rates remain in rubles.

## Attempt navigation

The student view shows completion separately from grading. Empty and whitespace-only answers count as missing. A student can review them or submit anyway. Drafts are scoped by user, assignment and attempt. A warning appears if browser storage fails.

## Limits

Subscription renewal is manual. Plans currently share features. No external deployment, automatic billing, physical device certification, offline synchronisation or independent accessibility audit is included. Historical active student counts use current archive state. General links cannot infer a match to a manually created record. Use personal links to avoid duplicates.

Check ROADMAP.md for deployment prerequisites.
## Verification

Go tests and Next.js production compilation passed. All 22 Playwright tests passed on an isolated Compose stack with Chrome, PostgreSQL, RustFS and Mailpit. The mobile attempt test covers draft recovery, whitespace, cancellation, submission with blanks and retry isolation. Responsive checks cover nine viewport widths.
