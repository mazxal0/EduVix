# Delivery sequence

Complete one feature at a time. Verify API behaviour, accessibility, responsive layouts and data compatibility before continuing. Record results in DEVELOPMENT_STATUS.md.

1. English product copy, sample bank, email and technical documentation.
2. Student attempt navigation with answer progress and a check for missing answers.
3. Cross-device recovery of unfinished attempts with version checks and explicit conflict handling.
4. Paginated journal reads and server-side reports based on measured workloads.
5. Evaluate spreadsheet imports with preview and rollback, calendar sync, groups and family access after tutor feedback.

## Tutor acquisition

The first release provides opt-in pages at /t/{slug}. Next, measure visits and contact clicks without recording message contents. Add trial lesson requests with teacher approval and a second availability check before booking. Keep public requests separate from private student records. Consider wildcard subdomains only after DNS, TLS and host validation are configured. Evaluate template choices and custom domains against actual teacher demand.

## Before external use

Test on physical devices and with screen readers. Configure HTTPS, trusted proxy rate limits, delivery monitoring and external SMTP. Isolate Mailpit. Implement account removal, file-inclusive export, retention rules and verified database and S3 recovery. Review authorisation and accessibility independently. Obtain legal review of privacy, minors, consent, data location, vendors, incidents, terms, refunds and task rights before using real student data.
