# Server Bmailer implementation report

Reviewed base commit on 2026-12-17 was `167ff72c92211b7500ff94e105e56005e52d61c0`. Verification used isolated test infrastructure. No deployment, production migration or live email test was performed.

**Production delivery remains disabled.** The mounted Server Bmailer API permits only the read-only snapshot. Authenticated campaign mutations return 409 before any queue, reservation or transport operation. The Next.js Server Bmailer proxy exports GET only. Delivery tests also return 409. The mailbox SMTP worker, bulk worker and existing bulk delivery policy are unchanged.

## Using the simulation

Open Server Bmailer as Admin or Tester and select **Try simulation**. Choose the built-in profile or a complete saved Mail Profile, optionally split recipients between two profiles, choose a count and open a mock inbox preview. Start, pause, resume, cancel, retry a simulated failure or reset. Exiting or reloading discards local state.

The browser uses four invented serials (SIM-1001 through SIM-1004), a shared address, a multi-address lead and one blocked address. Seven distinct addresses yield six selectable recipients, all at example.invalid. The simulator reads saved profiles through the existing GET endpoint. It renders plain text with fictional values and substitutes [sample] for unsupported fields. It never renders provider HTML, calls SMTP, submits a campaign, updates leads or writes a quota, suppression or delivery record. Results are deterministic examples. Cancellation preserves handoffs already made and cancels pending work. No inbox delivery is implied.

## Implemented contract

Backend paths below require an authenticated session. Missing sessions return 401 and incorrect roles return 403. Errors use `{"error":{"message":"…","fields":["…"]}}` with optional fields. Mail Infrastructure uses the existing authenticated dashboard proxy. The mounted server path is `/api/mailers/mailboxes/server`, abbreviated as SERVER below.

| Request | Access | Behavior |
| --- | --- | --- |
| GET SERVER | Developer | Array of summaries with id, name, origin, seven diagnostic indicators, diagnosticError, availability, dailyLimit, usedToday, reserved, remaining, lastUsageUpdate and resetTimezone. Full paths and credentials stay on the backend. |
| PUT SERVER | Developer | Public name and HTTPS api, optional id. Blank endpoint on edit preserves the current URL. Endpoint replacement clears diagnostics. Returns 204, 422 for invalid inputs or 409 for duplicates. |
| DELETE SERVER/:id | Developer | Returns 204. Recorded usage prevents deletion with 409. |
| POST SERVER/:id/test | Developer | Empty request or kind diagnostics probes health and readiness. Returns 200 on success, 502 on diagnostic failure or 409 for a stale revision or kind delivery. Re-read the list to see partial results. |
| GET SERVER/settings | Developer | dailyLimit, cooldownMin, cooldownMax and the 20 newest audit entries. |
| PATCH SERVER/settings | Developer | Accepts dailyLimit, the complete cooldown pair, or both. Valid ranges are 1–100000 and 30–90 seconds. Returns 204 or field-specific 422 errors. |
| GET /api/bmailers/server | Admin, Tester | Held snapshot shown below. No provider URL or recipient details. |
| GET /api/scraper/leads | Admin, Tester | Each lead includes source and serverEligibility keyed by address. Values are eligible, unauthorized or suppressed. |
| GET /api/mail-profiles | Admin, Tester | Existing read-only input to previews. Profile management stays Admin-only. |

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
  "deliveryAuthorized":false,"deliveryHold":"Server delivery is not connected.",
  "checkedAt":"2026-12-17T10:00:00.000Z"
}
```

Any HTTP response establishes reachability only. The API reports untested, unconfigured, unverified, authenticated or failed authentication independently. An empty 204 does not acknowledge a credential. A 401, 403 or negative acknowledgment fails authentication. DNS or service failure, timeout and invalid schema have separate safe messages. A failure example is `{"error":{"message":"Authentication failed. Check the backend diagnostic credentials."}}`. No raw upstream body is stored or returned.

Only public HTTPS hostnames on port 443 with simple public paths are accepted. URL credentials, IP literals, queries and fragments are rejected. Probes reject nonpublic DNS answers, pin a validated IP while preserving TLS host verification, disable connection reuse and never follow redirects. Health receives no credential. Only readiness for the exact configured base can receive the backend token. Availability reflects the last checks, goes stale after 15 minutes and does not authorize sending.

### Held snapshot example

```json
{
  "deliveryHold":"Server delivery is not connected.","deliveryAuthorized":false,
  "quota":{"dailyLimit":1000,"serverCount":2,"limit":2000,"used":17,"sent":17,
    "reserved":10,"remaining":1973,"authorizedRemaining":0,"available":1,
    "lastUsageUpdate":"2026-12-17T10:00:00.000Z","resetTimezone":"UTC"},
  "pool":{"leads":4,"uniqueAddresses":7,"suppressed":1,"unauthorized":5,"recipients":1},
  "statuses":{"queued":0,"processing":0,"accepted":0,"delivered":0,
    "failed":0,"bounced":0,"unsubscribed":0,"cancelled":0},
  "run":null,"review":[]
}
```

Configured total includes offline servers. Used is recorded daily usage, with sent retained as a compatibility alias. Remaining sums each server's nonnegative limit less usage and reservations. Authorized remaining stays zero. Midnight follows the database session timezone. Last usage update can be null for an empty day or legacy row. Usage is not synchronized from an external provider.

Pool counts deduplicate trimmed, lowercased valid addresses across leads. Source is excel_upload, public_record, manual_review or unknown for legacy records. No source, purchase or public record establishes permission. A separate authorization needs a source, evidence reference and effective timestamp, with no revocation or elapsed expiry. Suppressions for unsubscribe, hard bounce, complaint and manual block always override grants. Lead cleanup and re-import leave these records intact. No public grant endpoint is implemented.

Each latest-campaign address occupies one current state. Queued and processing precede handoff. Accepted records SMTP acceptance only. Delivered requires separate confirmation. A failed submission differs from a hard bounce. Unsubscribed and cancelled have separate counts. No provider webhook or live receipt verifier currently populates these outcomes.

## Database and rollback

The existing migration runner includes [server-apis.sql](../src/db/server-apis.sql). The migration is transactional and repeatable. Deploy schema before backend and dashboard. Test only in an isolated database.

- server_apis gains validated probe flags, authentication and a safe diagnostic error. Legacy code-only checks require a fresh probe.
- server_daily_usage gains reserved and updated_at. The server_capacity view supplies daily counters and availability. Triggers serialize capacity changes, reject negative reservations and prevent today's committed usage from exceeding the configured limit. Existing historical counters are retained.
- server_config_audit records actor ID, action, server ID when applicable, timestamp and numeric settings for settings changes. Server configuration mutations and audit writes share one SQL statement. No endpoint, token, lead address or message content enters the audit.
- server_authorizations is independent of lead storage and server_suppressions. The eligibility function and trigger recheck authorization when queuing and processing. Recipient status constraints include processing and cancelled. The existing unique submission key, fingerprint replay check and per-campaign unique address remain. No HTTP endpoint invokes reservation under the hold.

**Rollback** — Keep the delivery hold enforced. Before deployment take a verified database backup and record the application SHA. For an application rollback, revert the dashboard and API together and retain the stricter database guards, audit, grants and suppressions. The old UI cannot represent processing or cancelled states. For a schema rollback, stop writers and restore the pre-change backup into an isolated replacement database, reconcile newer usage, audit, grants and suppressions, and validate the hold and record counts before cutover. Avoid replaying the old permissive eligibility function or dropping recipient protections. A failed migration rolls back as one transaction.

## Environment and verification

Environment names only. Existing backend configuration uses DATABASE_URL, REDIS_URL, NODE_ENV, PORT, CORS_ORIGINS, TRUST_PROXY_HOPS, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQUESTS and RATE_LIMIT_KEY_PREFIX. The dashboard proxy uses BACKEND_API_URL. Optional backend-only diagnostics use SERVER_DIAGNOSTIC_BASE_URL and SERVER_DIAGNOSTIC_TOKEN. Existing mailbox tests use a disposable SMTP_ENCRYPTION_KEY. Browser simulation requires no credentials.

| Check | Result |
| --- | --- |
| Backend npm run typecheck and admin npx tsc --noEmit | Passed |
| Admin npm run lint | Passed. The backend has no ESLint script. |
| Backend node --test scripts/*.test.mjs | 12 passed using isolated PGlite, local Express, mocked transport and mocked DNS/HTTPS. Includes invalid responses, timeouts, failed auth, role enforcement, failed probes preserving leads, audit, capacity, suppressions, replay and delivery hold. |
| Backend node scripts/check-server-concurrency.mjs | Passed with PostgreSQL 19 on a private Unix socket. Requires initdb and pg_ctl on PATH. Applied all schemas twice, raced usage and limit writes, submitted six concurrent identical reservations and checked stale cleanup, replacement leads and independent suppression. Creates and removes a disposable cluster. |
| Admin node --test scripts/server-simulation.test.mjs | 3 passed covering duplicate and multiple addresses, interruption, cancellation, reset, completion, handoff versus receipt and retry. |
| Chromium component checks at 1440px and 390px | Passed with synthetic responses. Checked Mail Infrastructure, Lead Pool, Mail Profiles, server dashboard, two-profile preview, mock inbox and campaign controls. No external requests or mutation requests. |

No production credentials, live server probes, SMTP delivery, Gmail access or production infrastructure changes were used. The tests do not establish real provider readiness.

## Changed files

- Backend documentation — docs/server-bmailer.md, docs/postfix-health.openapi.json
- Backend schema — src/db/server-apis.sql
- Backend routes — src/routes/mailboxes.ts (actor ID only), scraper.ts, sending-settings.ts, server-apis.ts
- Backend services — src/services/server-audit.ts, server-diagnostics.ts, server-mail.ts, tsdr.ts
- Backend tests — scripts/check-server-concurrency.mjs, postfix-health.test.mjs, server-bmailer.test.mjs
- Admin under src/components/includes — developer/mail-infrastructure/{index,server-apis}.tsx, leads/pool/{index.tsx,types.ts}, server-bmailer/{index,bmailer-skeleton,campaign-progress-card,simulation-panel}.tsx and server-bmailer/simulation.ts. Removed the unreachable server-bmailer/reset-button.tsx and review-list.tsx production mutation controls.
- Admin tests — scripts/server-simulation.test.mjs

## Future dependencies and production readiness

- [x] Enforce the server hold in the backend and a read-only production dashboard.
- [x] Validate diagnostic responses and isolate browser simulation from delivery and real leads.
- [x] Enforce separate recipient authorization, suppression checks and configuration auditing.
- [ ] Deploy and verify the schema, timezone, audit retention, credential rotation and network egress controls in an approved environment.
- [ ] Integrate a trusted authorization evidence source, revocation handling and verified suppression feeds.
- [ ] Obtain explicit production approval and an approved provider. No authorization switch or live campaign API exists here.
- [ ] Implement authenticated receipt verification tied to a controlled test, provider message ID and server revision. Add signed event validation, replay protection and ordering before recording delivery.
- [ ] Integrate provider usage reconciliation and transactional reservations. Recheck permissions at handoff and recover interrupted operations without resubmitting accepted mail.

Production delivery remains on hold.
