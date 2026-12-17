import type { Pool, PoolClient } from "pg";
import { emailPattern, normalizedEmails } from "./mail-leads.ts";

export const deliveryHold = "Server delivery is not connected.";

// An HTTP response establishes connectivity only. Neither probe can authorize mail.
export function serverChecks(health: number | null, readiness: number | null) {
  return {
    connectivity: health === null && readiness === null ? "untested"
      : health || readiness ? "reachable" : "unreachable",
    health: health === null ? "untested" : health === 204 ? "healthy" : "failed",
    readiness: readiness === null ? "untested" : readiness === 204 ? "ready" : "not_ready",
    deliveryTest: "unverified",
    deliveryAuthorized: false,
    deliveryHold,
  };
}

export async function serverSnapshot(db: Pool | PoolClient) {
  const [quota, pool, counts] = await Promise.all([
    db.query(`SELECT s.daily_limit AS "dailyLimit", count(a.id)::int AS "serverCount",
        s.daily_limit * count(a.id) AS "limit", coalesce(sum(u.sent),0) AS used
      FROM tottyn_mail.server_settings s LEFT JOIN tottyn_mail.server_apis a ON true
      LEFT JOIN tottyn_mail.server_daily_usage u ON u.server_id=a.id AND u.usage_day=current_date
      WHERE s.singleton GROUP BY s.daily_limit`),
    db.query(`WITH leads AS MATERIALIZED (
        SELECT ${normalizedEmails} AS emails FROM tottyn_scraper.leads
      ), addresses AS (SELECT DISTINCT unnest(emails) AS email FROM leads),
      checked AS MATERIALIZED (
        SELECT tottyn_mail.server_recipient_eligibility(email) AS eligibility FROM addresses
      )
      SELECT (SELECT count(*)::int FROM leads) AS leads, count(*)::int AS "uniqueAddresses",
        count(*) FILTER (WHERE eligibility='eligible')::int AS recipients,
        count(*) FILTER (WHERE eligibility='suppressed')::int AS suppressed
      FROM checked`, [emailPattern.source.replace("(?:", "(")]),
    db.query(`SELECT count(*) FILTER (WHERE status='queued')::int AS queued,
        count(*) FILTER (WHERE status='accepted')::int AS accepted,
        count(*) FILTER (WHERE status='delivered')::int AS delivered,
        count(*) FILTER (WHERE status='bounced')::int AS bounced,
        count(*) FILTER (WHERE status='failed')::int AS failed,
        count(*) FILTER (WHERE status='unsubscribed')::int AS unsubscribed
      FROM tottyn_mail.server_campaign_recipients
      WHERE campaign_id=(SELECT id FROM tottyn_mail.server_campaigns ORDER BY created_at DESC,id DESC LIMIT 1)`),
  ]);
  const { dailyLimit, serverCount, limit, used } = quota.rows[0];
  return {
    deliveryHold, deliveryAuthorized: false,
    quota: { dailyLimit, serverCount, limit: Number(limit), used: Number(used), sent: Number(used), remaining: 0 },
    pool: pool.rows[0], statuses: counts.rows[0], run: null, review: [],
  };
}
