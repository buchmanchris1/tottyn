import type { Pool, PoolClient } from "pg";
import { emailPattern, normalizedEmails } from "./mail-leads.ts";

export const deliveryHold = "Campaign execution is disabled.";

export function serverChecks(
  health: number | null,
  readiness: number | null,
  healthOk = health === 204,
  readinessOk = readiness === 204,
  authentication = "untested",
) {
  return {
    connectivity:
      health === null && readiness === null
        ? "untested"
        : health || readiness
          ? "reachable"
          : "unreachable",
    health: health === null ? "untested" : healthOk ? "healthy" : "failed",
    readiness:
      readiness === null ? "untested" : readinessOk ? "ready" : "not_ready",
    authentication,
    deliveryTest: "unverified",
    deliveryAuthorized: false,
    deliveryHold,
  };
}

export async function serverSnapshot(db: Pool | PoolClient) {
  const [quota, pool, counts] = await Promise.all([
    db.query(`SELECT s.daily_limit AS "dailyLimit", count(c.id)::int AS "serverCount",
        s.daily_limit * count(c.id) AS "limit", coalesce(sum(c.used),0) AS used,
        coalesce(sum(c.reserved),0) AS reserved, coalesce(sum(c.remaining),0) AS remaining,
        max(c.updated_at) AS "lastUsageUpdate", 'UTC'::text AS "resetTimezone",
        count(*) FILTER (WHERE c.availability='available')::int AS available
      FROM tottyn_mail.server_settings s LEFT JOIN tottyn_mail.server_capacity c ON true
      WHERE s.singleton GROUP BY s.daily_limit`),
    db.query(
      `WITH leads AS MATERIALIZED (
        SELECT ${normalizedEmails} AS emails FROM tottyn_scraper.leads
      ), addresses AS (SELECT DISTINCT unnest(emails) AS email FROM leads),
      checked AS MATERIALIZED (
        SELECT tottyn_mail.server_recipient_eligibility(email) AS eligibility FROM addresses
      )
      SELECT (SELECT count(*)::int FROM leads) AS leads, count(*)::int AS "uniqueAddresses",
        count(*) FILTER (WHERE eligibility='eligible')::int AS recipients,
        count(*) FILTER (WHERE eligibility='unauthorized')::int AS unauthorized,
        count(*) FILTER (WHERE eligibility='suppressed')::int AS suppressed
      FROM checked`,
      [emailPattern.source.replace("(?:", "(")],
    ),
    db.query(`SELECT (SELECT phase FROM tottyn_mail.server_campaigns ORDER BY created_at DESC,id DESC LIMIT 1) AS phase,
        count(*) FILTER (WHERE status='queued')::int AS queued,
        count(*) FILTER (WHERE status='processing')::int AS processing,
        count(*) FILTER (WHERE status='accepted')::int AS accepted,
        count(*) FILTER (WHERE status='delivered')::int AS delivered,
        count(*) FILTER (WHERE status='bounced')::int AS bounced,
        count(*) FILTER (WHERE status='failed')::int AS failed,
        count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
        count(*) FILTER (WHERE status='unsubscribed')::int AS unsubscribed
      FROM tottyn_mail.server_campaign_recipients
      WHERE campaign_id=(SELECT id FROM tottyn_mail.server_campaigns ORDER BY created_at DESC,id DESC LIMIT 1)`),
  ]);
  const capacity = quota.rows[0];
  const { phase, ...statuses } = counts.rows[0];
  return {
    deliveryHold,
    deliveryAuthorized: false,
    quota: {
      ...capacity,
      limit: Number(capacity.limit),
      used: Number(capacity.used),
      sent: Number(capacity.used),
      reserved: Number(capacity.reserved),
      remaining: Number(capacity.remaining),
      authorizedRemaining: 0,
    },
    campaign: {
      phase,
      sent: statuses.delivered,
      failed: statuses.failed + statuses.bounced,
      remaining: statuses.queued + statuses.processing + statuses.accepted,
      needsReview: statuses.failed + statuses.bounced,
    },
    pool: pool.rows[0],
    statuses,
    run: null,
    review: [],
  };
}
