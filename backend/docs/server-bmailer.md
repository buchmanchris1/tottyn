# Server APIs and Server Bmailer

## Delivery remains on hold

The mounted server router supplies a read-only dashboard. Its previous snapshot counted only servers that passed a probe and returned an empty pool. The old Developer UI called an HTTP success “Live”. Neither observation establishes permission to send or proof of receipt.

The server router still rejects campaign mutations with HTTP 409 before any reservation, queue write or transport call. The Next.js Server Bmailer proxy exposes GET only. The separate SMTP worker and its existing hold are unchanged. No server worker, provider credentials, live test, inbound event endpoint or production authorization switch has been added.

## Implemented HTTP contract

All paths below are backend paths. Requests require a session and responses are uncached. Errors use `{ "error": { "message": "...", "fields": [] } }` with optional field names. Missing sessions return 401 and incorrect roles return 403.

| Method and path | Role | Result |
| --- | --- | --- |
| GET `/api/mailers/mailboxes/server` | Developer | Array of server summaries. The public origin replaces the full URL. |
| PUT `/api/mailers/mailboxes/server` | Developer | Accepts name, public HTTPS api and optional id. On edit, an omitted or empty api preserves the stored endpoint. Replacing it clears probe results. Returns 204. |
| POST `/api/mailers/mailboxes/server/:id/test` | Developer | Empty request or `{"kind":"diagnostics"}` checks both endpoints. Returns 200 with the checks on success, 502 on incomplete diagnostics, 409 on concurrent configuration changes. Re-read the list after a failed check. A delivery test request with `{"kind":"delivery"}` returns 409 before network access. |
| GET or PATCH `/api/mailers/mailboxes/server/settings` | Developer | Daily limit per server and cooldown settings. Saving a limit or range does not grant authorization. |
| GET `/api/bmailers/server` | Admin, Tester | Aggregate eligibility, daily usage and latest campaign status counts. No provider URLs or recipient addresses. |

Server summary example

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "name": "Example",
  "origin": "https://mail.example.invalid",
  "connectivity": "reachable",
  "health": "healthy",
  "readiness": "not_ready",
  "checkedAt": "2026-12-17T00:00:00Z",
  "deliveryTest": "unverified",
  "deliveryAuthorized": false,
  "deliveryHold": "Server delivery is not connected.",
  "dailyLimit": 1000,
  "usedToday": 17
}
```

A response from either path establishes HTTP reachability. Both requests failing to reach the host yields `unreachable`. A never-checked endpoint is `untested`. Only HTTP 204 from GET `/health` means healthy and only 204 from GET `/test` means ready. A server implementing only the old readiness endpoint will show a separate failed health check. The [probe specification](postfix-health.openapi.json) defines both credential-free calls. The dashboard never receives raw response bodies. Store only public base URLs here. Any future provider secret belongs in backend secret storage keyed by server ID, outside URLs, browser inputs, responses and logs.

Server Bmailer example

```json
{
  "deliveryHold": "Server delivery is not connected.",
  "deliveryAuthorized": false,
  "quota": {"dailyLimit":1000,"serverCount":2,"limit":2000,"used":17,"sent":17,"remaining":0},
  "pool": {"leads":4,"uniqueAddresses":5,"recipients":3,"suppressed":2},
  "statuses": {"queued":0,"accepted":0,"delivered":0,"bounced":0,"failed":0,"unsubscribed":0},
  "run": null,
  "review": []
}
```

Configured capacity includes every configured server. Usage sums existing daily counters for the database's current date, including offline servers. The legacy sent property mirrors recorded usage. Neither a health check nor a mock test increments usage. Authorized remaining capacity stays zero. There is no provider usage sync.

The pool counts distinct valid addresses after trimming and lowercasing. Each address counts as eligible unless explicitly suppressed for an unsubscribe, bounce, complaint or manual block. Statuses are mutually exclusive latest states per address in the newest server campaign. An empty ledger gives six zeroes. Queued means pending, accepted means provider handoff, delivered requires confirmed delivery, bounced means returned, failed means unsuccessful submission, and unsubscribed means opted out.

## Required database changes

The existing backend migration runner already loads [server-apis.sql](../src/db/server-apis.sql). Apply the repeatable migration before deploying the API and deploy the dashboard after it. No production database was changed during development.

- Add nullable health_code, readiness_code and checked_at to server_apis. Null means untested and zero records a transport failure. Legacy status and message remain for compatibility. Existing passed results confer no readiness.
- Reuse server_settings and server_daily_usage. No new quota counter or backfill is required.
- Add server_suppressions keyed by normalized email. The eligibility function and recipient trigger reject ineligible queue entries. Bounced and unsubscribed states add suppressions.
- Add server_campaigns with a unique submission_key and request_hash, plus server_campaign_recipients keyed by campaign and normalized email. These tables are isolated from the SMTP worker. The reservation function returns the same campaign on a matching replay and raises SQLSTATE 23505 for conflicting reuse. No HTTP handler invokes it under the hold.

## Proposed future contract, inactive

A future approved integration would submit a stable UUID submissionKey with the campaign settings to POST `/api/bmailers/server/run`. The backend would validate and hash the canonical request, reserve the key and insert eligible unique recipients in one transaction. Matching retries would return the original campaign ID without reinsertion. Changed payloads with the same key would return 409. Recheck suppression immediately before any handoff. The current hold takes precedence over all these steps.

Verified tests would require a controlled destination and independently authenticated receipt tied to the test ID, provider message ID and server revision. Preserve unverified status for acceptance alone. Future receipt processing would need a durable event ledger with unique provider event IDs, authenticated event verification, ordering rules and atomic suppression updates. No browser assertion, probe, provider acceptance or fixture constitutes verified delivery.

## Offline checks

From backend run `node --test scripts/postfix-health.test.mjs scripts/server-bmailer.test.mjs`. The suite uses in-memory PostgreSQL, local Express requests, mocked DNS/HTTPS and a mock Nodemailer transport. No external API, live SMTP server or production database is required.
