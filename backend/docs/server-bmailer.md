# Server BMailer integration

**Campaign execution remains disabled.** Only a Developer can explicitly confirm one fixed test message. Registration, health checks and adding a sender never send mail. The Admin and Tester page reads the snapshot. Its Start and Reset controls are disabled, the Next.js campaign proxy exports GET only and authenticated campaign writes still return 409. There is no campaign dispatch worker. The normal mailbox worker and policy are unchanged.

## Administration

In Developer → Mail Infrastructure use Add Server. The diagnostics flask performs read-only checks. Test message opens that server's identity and recipient selector, revision, UUID and recent history. Review test generates one UUID and confirmation submits it. Use Refresh for one pending message or Reload to reread local history. These actions do not resubmit mail.

Server Quota uses the same card as Mailbox Quota. The sent value measures provider submissions charged to the daily limit. Reservations reduce remaining quota. The BMailing ring shows the share processed for the latest campaign, excluding cancelled and unsubscribed addresses. Sent counts destination SMTP confirmations, Failed combines failures and bounces, Remaining includes local acceptance awaiting confirmation, and Needs review flags failed or bounced recipients. Test messages never contribute to campaign counts. The old simulation stays isolated in offline tests.

## Implemented contract

Backend paths below require an authenticated session. Missing sessions return 401 and incorrect roles return 403. Errors use `{"error":{"message":"…","fields":["…"]}}` with optional fields. Mail Infrastructure uses the existing authenticated dashboard proxy. The mounted server path is `/api/mailers/mailboxes/server`, abbreviated as SERVER below.

| Request | Access | Behavior |
| --- | --- | --- |
| GET SERVER | Developer | Array of summaries with id, revision, name, origin, seven diagnostic indicators, diagnosticError, availability, dailyLimit, usedToday, reserved, remaining, lastUsageUpdate and resetTimezone. Full paths and credentials stay on the backend. |
| PUT SERVER | Developer | Public name and HTTPS api, optional id. Blank endpoint on edit preserves the current URL. Endpoint replacement clears diagnostics. Returns 204, 422 for invalid inputs or 409 for duplicates. |
| DELETE SERVER/:id | Developer | Returns 204. Recorded usage prevents deletion with 409. |
| POST SERVER/:id/test | Developer | Empty request or kind diagnostics probes health and readiness. Returns 200 on success, 502 on diagnostic failure or 409 for a stale revision or kind delivery. Re-read the list to see partial results. |
| GET SERVER/:id/tests | Developer | Returns scopes, blocked (a reason or null) and history (20 newest attempts with normalized events). A scope includes id, name, from, to and fingerprint. |
| POST SERVER/:id/tests | Developer | Requires key, scope, fingerprint and confirmed true. Returns 202 for provider acceptance, 200 for a known key, 422 for malformed confirmation, 409 for conflicts or failed eligibility, 502 on upstream failure. |
| POST SERVER/:id/tests/:attempt/refresh | Developer | Reads the provider state once. Returns 204 after recording the result or safe error. Returns 409 for an unavailable, leased, unknown or terminal attempt. |
| GET SERVER/settings | Developer | dailyLimit, cooldownMin, cooldownMax and the 20 newest audit entries. |
| PATCH SERVER/settings | Developer | Accepts dailyLimit, the complete cooldown pair, or both. Valid ranges are 1–100000 and 30–90 seconds. Returns 204 or field-specific 422 errors. |
| GET /api/bmailers/server | Admin, Tester | Held snapshot shown below. No provider URL or recipient details. |
| GET /api/scraper/leads | Admin, Tester | Each lead includes source and serverEligibility keyed by address. Values are eligible, unauthorized or suppressed. |
| GET /api/mail-profiles | Admin, Tester | Separate from the fixed test message. Profile management stays Admin-only. |

### Diagnostic example

Dashboard request

```http
POST /api/mailers/mailboxes/server/00000000-0000-4000-8000-000000000001/test
Content-Type: application/json

{"kind":"diagnostics"}
```

The backend makes read-only GET requests to the configured base plus `/health` and `/test`. See the [OpenAPI specification](postfix-health.openapi.json). Each accepts an empty 204 or a 200 with JSON content type, at most 4096 bytes and the exact response schema. Example bodies in request order

```json
{"status":"healthy"}
```
```json
{"status":"ready","authenticated":true}
```

Successful diagnostic response when a backend credential was provided and acknowledged

```json
{
  "connectivity":"reachable","health":"healthy","readiness":"ready",
  "authentication":"authenticated","deliveryTest":"unverified",
  "deliveryAuthorized":false,"deliveryHold":"Campaign execution is disabled.",
  "checkedAt":"2026-12-17T10:00:00.000Z"
}
```

Any HTTP response establishes reachability only. The API reports untested, unconfigured, unverified, authenticated or failed authentication independently. An empty 204 does not acknowledge a credential. A 401, 403 or negative acknowledgment fails authentication. DNS or service failure, timeout and invalid schema have separate safe messages. A failure example is `{"error":{"message":"Authentication failed. Check the backend diagnostic credentials."}}`. No raw upstream body is stored or returned.

Only public HTTPS hostnames on port 443 with simple public paths are accepted. URL credentials, IP literals, queries and fragments are rejected. Probes reject nonpublic DNS answers, pin a validated IP while preserving TLS host verification, disable connection reuse and never follow redirects. Health receives no credential. Only readiness for the exact configured base can receive the backend token. Availability reflects the last checks, goes stale after 15 minutes and does not authorize sending.

### Held snapshot example

```json
{
  "deliveryHold":"Campaign execution is disabled.","deliveryAuthorized":false,
  "quota":{"dailyLimit":1000,"serverCount":2,"limit":2000,"used":17,"sent":17,
    "reserved":10,"remaining":1973,"authorizedRemaining":0,"available":1,
    "lastUsageUpdate":"2026-12-17T10:00:00.000Z","resetTimezone":"UTC"},
  "pool":{"leads":4,"uniqueAddresses":7,"suppressed":1,"unauthorized":5,"recipients":1},
  "statuses":{"queued":0,"processing":0,"accepted":0,"delivered":0,
    "failed":0,"bounced":0,"unsubscribed":0,"cancelled":0},
  "campaign":{"phase":null,"sent":0,"failed":0,"remaining":0,"needsReview":0},
  "run":null,"review":[]
}
```

Configured total includes offline servers. Used is recorded daily usage, with sent retained as a compatibility alias. Remaining sums each server's nonnegative limit less usage and reservations. Authorized remaining stays zero. The accounting day starts at midnight UTC. Last usage update can be null for an empty day or legacy row. Usage is not synchronized from an external provider.

Pool counts deduplicate trimmed, lowercased valid addresses across leads. Source is excel_upload, public_record, manual_review or unknown for legacy records. No source, purchase or public record establishes permission. A separate authorization needs a source, evidence reference and effective timestamp, with no revocation or elapsed expiry. Suppressions for unsubscribe, hard bounce, complaint and manual block always override grants. Lead cleanup and re-import leave these records intact. No public grant endpoint is implemented.

Each latest-campaign address occupies one current state. Queued and processing precede handoff. Accepted records SMTP acceptance only. Delivered requires separate confirmation. A failed submission differs from a hard bounce. Unsubscribed and cancelled have separate counts. No provider webhook or live receipt verifier currently populates these outcomes.

## Explicit test contract

Use only the scope and fingerprint returned by the same server. The browser cannot supply a recipient, template, HTML or credentials. This synthetic request shows the shape. The placeholder hash will fail validation against a real message.

```json
{"key":"00000000-0000-4000-8000-000000000001","scope":"00000000-0000-4000-8000-000000000002","fingerprint":"0000000000000000000000000000000000000000000000000000000000000000","confirmed":true}
```

Example accepted response

```json
{"id":"00000000-0000-4000-8000-000000000001","providerId":"00000000-0000-4000-8000-000000000003","state":"queued","problem":null,"duplicate":false}
```

Tottyn creates the five provider fields in order from the approved sender, recipient and restricted display name. Subject is the name followed by “ integration test”. The HTML contains the name in an h2 and “Authorized integration test.” in a paragraph. The fingerprint is SHA-256 over the exact UTF-8 JSON bytes. POST /send uses a submission bearer and Idempotency-Key equal to the request UUID. The client requires a UUID, recognized status and duplicate false on 202 or true on 200. No POST status establishes final delivery.

GET /messages/:id uses the submission bearer. The current parser expects this illustrative SQLite format and treats timestamps as UTC. Confirm the format and timezone with the operator before rollout. The UUID must match. Only normalized status and time are retained for events. Free text and raw errors are discarded.

```json
{"id":"00000000-0000-4000-8000-000000000003","status":"delivered","created_at":"2026-12-19 10:00:00","updated_at":"2026-12-19 10:00:30","events":[{"event_type":"accepted","error_code":null,"created_at":"2026-12-19 10:00:01"},{"event_type":"delivered","error_code":null,"created_at":"2026-12-19 10:00:30"}]}
```

Queued means recorded, processing is unresolved, accepted means local Postfix acceptance, and delivered means destination SMTP acceptance. Inbox placement is unknown. Failed, bounced, cancelled and delivered end polling. A bounce adds an independent suppression. The HTTPS client uses the same DNS and TLS policy as diagnostics, a six-second request timeout, 64 KiB message response limit and at most 256 events. The backend accepts at most 8 KiB for infrastructure JSON.

## Configuration and verification boundary

Use a backend secret manager to inject the following names. Do not store values in Git, the dashboard, SQL, command arguments or logs.

- DATABASE_URL, REDIS_URL and existing API environment settings remain required. BACKEND_API_URL is the dashboard server's backend origin.
- The reference for each instance is its UUID without hyphens, uppercased. Replace ID in BMAILER_ID_BASE_URL, BMAILER_ID_DIAGNOSTIC_TOKEN and BMAILER_ID_SUBMISSION_TOKEN with that reference. The normalized URL must exactly match. Map the provider's SERVER_DIAGNOSTIC_TOKEN and SERVER_SUBMISSION_TOKEN to the respective distinct high-entropy secrets (16–2048 printable non-space ASCII characters). A legacy SERVER_DIAGNOSTIC_BASE_URL and SERVER_DIAGNOSTIC_TOKEN pair can only diagnose.
- Rotate in the secret manager and restart all API and worker processes together. The stored digest of the URL and credential pair invalidates prior test readiness on rotation. Run both diagnostics again. Only fresh, validated 200 JSON probes with authenticated readiness permit a test. A 204 is diagnostic only. The provider checks submission permission independently.
- BMAILER_SYNC_ENABLED enables the read-only worker only when explicitly set to 1. Manual refresh works independently. No setting enables campaign execution.

The first intended binding is TechSaws on https://api.techsaws.com with tmnotice@techsaws.com and the single operator-approved Gmail address supplied privately. Nothing is seeded. No provider capability discovery endpoint was supplied. A trusted operator must verify the exact scope against provider restrictions and record evidence separately. Do not accept user uploads as grants.

1. Register the server and obtain its UUID and revision. Preserve the URL when renaming. Replacing an endpoint increments the revision, clears diagnostics and invalidates previous scope selections. Resolve pending work before replacement.
2. With a restricted provisioning role, record server_domains by server_id, revision and lowercase domain. Set verification_ref only after verification. Insert server_identities for that tuple with sender, sender_name, optional daily_limit and independent verification_ref. A null reference at either level disables selection. Keep identity and scope bindings immutable. Revoke old approvals before replacing them.
3. Require a current server_authorizations row for the normalized recipient with source, evidence_ref and authorized_at. Record server_test_scopes for that identity_id and recipient with approval_ref. Set revoked_at to revoke. A test scope never authorizes campaigns. Restrict table grants so the web role cannot issue new approvals. The web app has no provisioning or token entry endpoint.
4. Check authorization, expiration, suppressions, credential revision and the operator's external provider limits before any separately approved real test. Registration and quota totals provide no proof of SMTP capacity.

## Persistence, concurrency and recovery

The existing db:migrate runner applies src/db/server-apis.sql in a transaction. It adds domain, identity and scope tables, verified_tests, server_attempts, server_events, due-work and uniqueness indexes, credential stamps and cooldown timestamps. server_campaigns has a separate phase and identity. server_dispatches records staging keys, provider IDs, review flags and reservation dates. Draft to ready checks identity and recipient evidence and stages unique work. Cancellation marks queued entries cancelled. The transition guard models running, paused, completed and failed but rejects entry into running. Future execution needs separate provider approval, per-recipient rechecks, dispatch reservation and recovery code. These are intentionally unavailable.

Each test locks its server row and takes a shared settings lock, reserves one UTC unit and commits an uncertain attempt and actor audit before the network write. A random per-instance cooldown respects the configured 30–90 second bounds. Limits include outstanding reservations. An optional identity limit counts non-released attempts. Clear validation or authentication rejection releases the reservation. Acceptance charges exactly once even if a later event reports failure or cancellation. Uncertain outcomes retain the reservation. An unresolved scope blocks a second key. Identical replays read the recorded outcome. Conflicting replays return 409.

The optional worker claims up to eight due records per pass using SKIP LOCKED and a 60-second fenced lease, with a five-second pause between passes. It reads pending states at 30-second intervals and backs off five minutes after errors. It never calls /send. Repeated event tuples are unique, and older snapshots cannot regress state. A stale revision cannot redirect reads. Shutdown stops claiming work and drains the active read. Review the audit table, attempt problems and bmailer_sync_failed logs. Unknown outcomes without provider IDs need manual provider journal investigation using the request key. Never recreate or replay those submissions. There is no provider lookup-by-key contract.

## Deployment and rollback

Back up the database, check UTC accounting at cutover, restrict egress, verify database permissions and test the migration twice in staging before any approved rollout. Apply the schema before the backend and dashboard. Start with no credentials or worker enabled. No deployment was performed here.

For rollback stop writers, disable the worker, remove the instance credentials and revert the API and UI together. Retain populated tables, authorization records, suppressions, usage and idempotency history. For an unused installation only, run src/db/rollback-server-tests.sql manually and immediately reapply the previous revision of server-apis.sql to restore prior capacity definitions. The rollback refuses populated integration data. For a populated schema restore a backup into a separate database and reconcile newer records before any cutover.

## Offline verification

- From backend run npm run typecheck and node --test scripts/*.test.mjs with disposable test configuration. Run node scripts/check-server-concurrency.mjs with initdb and pg_ctl on PATH as an unprivileged user. It creates and removes its own Unix-socket PostgreSQL cluster, checks migrations, rollback, concurrency, lead integrity, and runs check-bmailer.mjs with mock HTTPS and local Express.
- From admin run npx tsc --noEmit, npm run lint and node --test scripts/*.test.mjs. For node scripts/check-server-ui.mjs set BROWSER_TOOLS to a disposable npm project with esbuild, playwright-core and @sparticuz/chromium. It intercepts network requests and tests both 1440px and 390px layouts.
- Real credential validation, recipient approval, exact production event schema, SMTP confirmation and production capacity remain external checks. No live email, VPS changes or external provider tests were performed.

## Verification record and file inventory

The isolated run passed 14 backend tests, three admin simulation tests, native PostgreSQL migration and concurrency checks, and Chromium at 1440 and 390 pixels. Backend, admin and mobile TypeScript passed. Admin and mobile ESLint and Expo public config passed. Expo Doctor passed 19 of 20 checks. It expects React Native 0.88.2 and the unchanged mobile workspace uses 0.88.1. No device or production service was used.

The following paths include the pre-existing dashboard edits in the working tree.

| Area | Files relative to that project |
| --- | --- |
| Backend runtime | src/app.ts, src/server.ts, src/routes/server-apis.ts |
| Backend services | src/services/bmailer-client.ts, bmailer-tests.ts, bmailer-sync.ts, server-diagnostics.ts, server-mail.ts |
| Database | src/db/server-apis.sql, src/db/rollback-server-tests.sql |
| Backend checks | scripts/bmailer-client.test.mjs, check-bmailer.mjs, check-server-concurrency.mjs, server-bmailer.test.mjs |
| Documentation | docs/server-bmailer.md |
| Admin proxy | src/app/api/mailboxes/[[...path]]/route.ts |
| Shared card | src/components/common/quota-card.tsx |
| Developer | src/components/includes/developer/mail-infrastructure/server-apis.tsx, server-tests.tsx |
| Server BMailer | src/components/includes/server-bmailer/index.tsx, bmailer-skeleton.tsx, campaign-progress-card.tsx, previous removal of simulation-panel.tsx |
| Browser checks | scripts/check-server-ui.mjs |

**Readiness decision** — Registration and the scoped model passed isolated checks. Authentication, single-test submission and status reconciliation passed against mocks only. Before live use, verify approved secrets, evidence, network policy, API schema and timestamps, and the provider's actual restrictions. Campaigns remain blocked at both the API and database transition boundaries.
