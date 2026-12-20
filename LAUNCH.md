# EduVix launch checklist

Planning document. Unchecked items require verification, even when code already exists. Record the responsible person, date and evidence in a private release log. Never attach credentials, customer records or unredacted payment payloads. Treat this as a technical and business review, not a legal opinion.

## Legal draft review

The Russian documents at /legal are drafts, not operative terms. Use synthetic data only. Fill LEGAL_NAME, LEGAL_INN, LEGAL_REGISTRATION, LEGAL_ADDRESS, LEGAL_SUPPORT and LEGAL_PRIVACY on the web service. Only public information belongs in these fields. Confirm publisher identity, minors, tax and receipt status, support channels, processing roles, actual vendors and countries, retention and deletion timelines, publication restrictions and refund processing with qualified reviewers.

Before enabling a final edition, archive the approved texts and update both api/legal.go and web/app/legal/version.ts, the draft notices and tests. Existing accounts have no retroactive acceptance. Collect fresh acceptance for material changes. Current records store the version beside account creation, booking and publication timestamps. Removing a booking also removes its consent record. Define evidence retention and a withdrawal workflow before release. Do not rely on a checkbox alone to establish the right to publish personal data.

References — [processing grounds](https://www.consultant.ru/document/cons_doc_LAW_61801/315f051396c88f1e4f827ba3f2ae313d999a1873/), [separate consent](https://www.consultant.ru/document/cons_doc_LAW_61801/6c94959bc017ac80140621762d2ac59f6006b08c/), [publication consent](https://www.consultant.ru/document/cons_doc_LAW_61801/591acc70f577873c1ee54765eda110b7a0271eaf/), [consumer cancellation](https://www.consultant.ru/document/cons_doc_LAW_305/758e2cfdf136a621c8f66dcb3372b772c7b5e6e8/).

## Before collecting real data

### Founder and privacy lead

- [ ] Identify the operator and seller, tax status, bank account, contact address and support mailbox. Confirm rights to software, fonts, exam materials and teacher uploads. Review whether the intended activities need an education licence.
- [ ] Map every data flow. Include guest leads, invitations, pupil cards created before registration, contacts, files, answers, scores, private notes, billing, IP logs, analytics, cookies, backups and support. Assign purpose, legal basis, recipients, retention period and deletion owner to each. Keep personal identifiers out of UTM parameters.
- [ ] Determine the roles of EduVix and each tutor per purpose. Agree processing instructions, permitted access, incident escalation and deletion on termination. Verify age and guardian workflows before accepting minors. Keep pupil information private by default.
- [ ] Document Russian database locations including replicas and backups. Review CDN, DNS, Telegram, DeepSeek, mail and analytics separately. Disable unreviewed external transfers. Exclude real pupil details from AI prompts, logs and notifications.
- [ ] Review and submit the operator notice before processing unless a documented exemption applies. Assess separate cross-border notification and restrictions before enabling any relevant transfer. Retain filing evidence.
- [ ] Publish the privacy policy, cookie information, user agreement and support contacts in Russian and English. Link them from registration, booking, public pages and settings. Where consent is used, collect it separately, record version, purpose, timestamp and withdrawal. Keep marketing optional. Review consent for public tutor data.
- [ ] Test access, correction, export, withdrawal and deletion requests, including archived pupils, public links and restored backups. Document lawful retention exceptions.
- [ ] Prepare an incident procedure with an on-call contact. Contain, preserve evidence, assess harm, rotate credentials and log decisions. For incidents covered by Article 21(3.1), notify the regulator within 24 hours of discovery and report the investigation within 72 hours of discovery. Rehearse this with synthetic data.

Legal review references for Russia — [152-FZ](https://www.consultant.ru/document/cons_doc_LAW_61801/), especially Articles 6, 9, 10.1, 12, 18, 18.1, 19, 21 and 22. Recheck the effective version before release.

### Infrastructure and application owner

- [ ] Create separate staging and production environments. Use synthetic staging data. Rotate exposed credentials including the bot token. Keep secrets outside Git, build contexts, browser bundles and logs. Verify revocation and access recovery.
- [ ] Restrict SSH to named keys and trusted sources, test fallback access, apply security updates and enable MFA for hosting, DNS, GitHub, admin and payment accounts. Restrict database, S3, API and monitoring to private interfaces. Confirm only intended public ports are reachable.
- [ ] Validate Compose with production settings. Configure certificate renewal for apex and wildcard. Verify HTTPS, trusted proxy headers, allowed hosts, upload limits, security headers and redirect behavior. Reject unexpected hosts. Keep session cookies host-only, Secure, HttpOnly and SameSite. Test requests from a sibling tutor subdomain.
- [ ] Check CSRF, XSS, password hashing, session expiry, logout and single-use recovery links. Test access across unrelated teachers, pupils, administrators and anonymous guests for every endpoint, object and file. Check unpublished tutor pages and expired share links.
- [ ] Set per-client and per-account limits behind the proxy for login, registration, recovery, trial booking, uploads and AI. Test two distinct clients. Verify private S3 access, file type and size validation, safe rendering, quotas and orphan cleanup.
- [ ] Enable production STARTTLS mail, SPF, DKIM and DMARC. Test verification and recovery with a controlled mailbox. Check Telegram unlinking and reminder deduplication. Disable optional integrations until verified.
- [ ] Automate encrypted off-host PostgreSQL and S3 backups. Define retention, recovery point and recovery time targets. Restore to an isolated environment, verify counts and attachments, then record actual restore time.
- [ ] Alert on downtime, certificate expiry, disk, memory, 5xx errors, failed backups and payment discrepancies. Scrub secrets and personal data from logs. Assign alert owners.
- [ ] Run Go and browser suites, dependency checks, RU/EN mobile tests, concurrent booking and load tests. Record release SHA, schema compatibility and previous DNS values. Smoke-test through HTTPS before cutover. Rehearse rollback without discarding new writes.

## Before accepting money

### Commercial and accounting owner

- [ ] Start with access to EduVix sold to tutors. Keep tuition payments outside EduVix. Identify contracting parties, B2B and consumer terms, applicable taxes, cash register obligations and receipt method with an accountant. Document refund and correction procedures. Verify eligibility before choosing a tax regime.
- [ ] Approve one pilot offer or document actual differences between plans. The current plans share features. Define trial duration, billing periods, expiry, access to data after expiry, cancellation and support response times. Show total price and manual renewal before payment.
- [ ] Publish seller details, offer, service description, payment terms and refund instructions. Store the accepted version with each order. Confirm the provider contract, settlement account, payment methods, fees and payout schedule. Check unit economics after taxes, fees, refunds, AI and support.
- [ ] Approve a receipt flow for successful payments, partial and full refunds. A payment confirmation is not a fiscal receipt. Verify delivery, failure alerts and reconciliation against provider reports.

### Proposed checkout design for engineering

No production payment integration is enabled by this document. Current access is granted manually via api/access.go. Lesson packages and ledger entries track amounts already received.

1. Authenticate a teacher. Resolve plan, period and integer kopecks from web/plans.json on the server. Snapshot the order, currency, teacher, offer version and unique checkout request key. Reject unsupported plan changes.
2. Create a one-time YooKassa payment from Go using a stable Idempotence-Key per attempt and a fixed HTTPS return URL on the apex. Store the provider payment ID with a unique constraint. Redirect to hosted checkout. Do not collect card data.
3. Accept provider notifications at a dedicated HTTPS endpoint. Verify the payment by authenticated provider API lookup. Match merchant, live/test mode, payment ID, order, amount, RUB and succeeded status. Never grant access based on a redirect, client-supplied amount or notification body alone.
4. Lock the order and studio in one PostgreSQL transaction. Insert one entitlement per order, extend from the latest of now, trial end and paid end, then record an audit entry. Keep administrative adjustments distinct. Duplicate callbacks must not extend twice. A second successful charge for one order needs investigation.
5. Acknowledge after durable processing. Retry transient failures and reconcile pending orders, refunds, receipts and payouts independently. Show pending, success and failure in RU and EN. Handle refunds against the original entitlement without removing unrelated later purchases.
6. In sandbox verify success, rejection, cancellation, delayed confirmation, server timeout, duplicate and reordered callbacks, forged amounts, expired trials, concurrent renewals, receipt failure and partial/full refunds. Test live only with merchant approval.

Provider references — [checkout](https://yookassa.ru/developers/payment-acceptance/getting-started/quick-start), [notifications](https://yookassa.ru/developers/using-api/webhooks), [merchant terms](https://yookassa.ru/docs/support/payments/conditions).

## Later decisions

- [ ] Recurring billing requires a separate product decision. Review consent, price disclosure, electronic withdrawal of payment credentials, cancellation and scheduled charge suppression before enabling it.
- [ ] For tuition, first consider each tutor's own hosted payment link. If EduVix takes commission, evaluate [split payments](https://yookassa.ru/developers/solutions-for-platforms/split-payments/basics), seller onboarding, contracts, receipts, disputes and refunds before handling funds.
- [ ] Review monthly revenue, trial conversion, churn, overdue receipts, refunds, infrastructure costs and support load. Revisit access rights and restore tests regularly.
