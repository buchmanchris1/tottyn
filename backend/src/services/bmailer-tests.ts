import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { postgres } from "./connections.ts";
import {
  credentials,
  provider,
  testPayload,
  uuid,
  type Scope,
} from "./bmailer-client.ts";

export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await postgres.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

function ready(server: {
  id: string;
  api: string;
  checked_credentials: string;
  authentication: string;
  availability: string;
  health_code: number;
  readiness_code: number;
}) {
  const auth = credentials(server);
  return auth?.stamp &&
    server.checked_credentials === auth.stamp &&
    server.authentication === "authenticated" &&
    server.availability === "available" &&
    server.health_code === 200 &&
    server.readiness_code === 200
    ? auth.stamp
    : undefined;
}

const historySql = `SELECT a.id,a.provider_id AS "providerId",a.state,a.problem,a.created_at AS "createdAt",
  a.accepted_at AS "acceptedAt",a.checked_at AS "checkedAt", a.provider_updated AS "updatedAt",
  ARRAY(SELECT jsonb_build_object('state',state,'at',occurred_at) FROM tottyn_mail.server_events
    WHERE attempt_id=a.id ORDER BY occurred_at,array_position(ARRAY['queued','processing','accepted','delivered','failed','bounced','cancelled'],state)) AS events
  FROM tottyn_mail.server_attempts a WHERE a.server_id=$1 ORDER BY a.created_at DESC LIMIT 20`;

export async function testOptions(id: string) {
  const {
    rows: [s],
  } = await postgres.query(
    `SELECT a.*,c.availability,c.remaining,a.next_test_at>now() AS cooling
    FROM tottyn_mail.server_apis a JOIN tottyn_mail.server_capacity c USING(id) WHERE a.id=$1`,
    [id],
  );
  if (!s) return;
  const { rows } = await postgres.query<Scope>(
    `SELECT * FROM tottyn_mail.verified_tests v WHERE server_id=$1 AND revision=$2
    AND NOT EXISTS (SELECT 1 FROM tottyn_mail.server_attempts WHERE scope_id=v.scope_id
      AND state IN ('uncertain','queued','processing','accepted'))
    AND (daily_limit IS NULL OR daily_limit>(SELECT count(*) FROM tottyn_mail.server_attempts
      WHERE identity_id=v.identity_id AND usage_day=(now() AT TIME ZONE 'UTC')::date AND accounting<>'released'))
    ORDER BY sender,recipient`,
    [id, s.revision],
  );
  const scopes = rows.flatMap((scope) => {
    const payload = testPayload(scope);
    return payload
      ? [
          {
            id: scope.scope_id,
            from: scope.sender,
            name: scope.sender_name,
            to: scope.recipient,
            fingerprint: payload.fingerprint,
          },
        ]
      : [];
  });
  const history = (await postgres.query(historySql, [id])).rows;
  const blocked = !credentials(s)?.stamp
    ? "Credentials not configured"
    : s.authentication === "failed"
      ? "Authentication failed"
      : !ready(s)
        ? "Run authenticated diagnostics"
        : !scopes.length
          ? "No available verified scope. Check approval, limits and pending tests."
          : !s.remaining
            ? "Daily limit reached"
            : s.cooling
              ? "Cooldown in progress"
              : null;
  return { scopes, history, blocked };
}

type Input = {
  key: string;
  scope: string;
  fingerprint: string;
  confirmed: true;
};
export function confirmed(data: unknown): data is Input {
  if (!data || typeof data !== "object" || Object.keys(data).length !== 4)
    return false;
  const v = data as Input;
  return (
    v.confirmed === true &&
    typeof v.key === "string" &&
    uuid.test(v.key) &&
    typeof v.scope === "string" &&
    uuid.test(v.scope) &&
    typeof v.fingerprint === "string" &&
    /^[a-f0-9]{64}$/.test(v.fingerprint)
  );
}
const conflict = (message: string) => ({
  status: 409,
  body: { error: { message } },
});
export async function submitTest(id: string, actor: string, input: Input) {
  const { key, scope, fingerprint } = input;
  const result = await transaction(async (db) => {
    const {
      rows: [server],
    } = await db.query(
      `SELECT *,next_test_at>clock_timestamp() AS cooling
      FROM tottyn_mail.server_apis WHERE id=$1 FOR UPDATE`,
      [id],
    );
    if (!server) return conflict("Server unavailable.");
    const {
      rows: [old],
    } = await db.query(
      `SELECT id,provider_id AS "providerId",state,problem,
      server_id=$2 AND actor_id=$3 AND scope_id=$4 AND fingerprint=$5 AS matches
      FROM tottyn_mail.server_attempts WHERE id=$1`,
      [key, id, actor, scope, fingerprint],
    );
    if (old)
      return old.matches
        ? {
            status: 200,
            body: {
              id: old.id,
              providerId: old.providerId,
              state: old.state,
              problem: old.problem,
              duplicate: true,
            },
          }
        : conflict("That key belongs to another request.");
    const {
      rows: [settings],
    } = await db.query(
      "SELECT * FROM tottyn_mail.server_settings WHERE singleton FOR SHARE",
    );
    const {
      rows: [capacity],
    } = await db.query(
      "SELECT * FROM tottyn_mail.server_capacity WHERE id=$1",
      [id],
    );
    const stamp = ready({ ...server, availability: capacity.availability });
    if (!stamp)
      return conflict("Check credentials and run authenticated diagnostics.");
    const {
      rows: [grant],
    } = await db.query(
      `SELECT * FROM tottyn_mail.verified_tests WHERE scope_id=$1
      AND server_id=$2 AND revision=$3 FOR SHARE`,
      [scope, id, server.revision],
    );
    const payload = grant && testPayload(grant);
    if (!payload || fingerprint !== payload.fingerprint)
      return conflict("Test identity or recipient is no longer authorized.");
    if (server.cooling || !capacity.remaining)
      return conflict("Cooldown active or daily quota exhausted.");
    if (grant.daily_limit) {
      const {
        rows: [usage],
      } = await db.query(
        `SELECT count(*) AS used FROM tottyn_mail.server_attempts
        WHERE identity_id=$1 AND usage_day=(now() AT TIME ZONE 'UTC')::date AND accounting<>'released'`,
        [grant.identity_id],
      );
      if (Number(usage.used) >= grant.daily_limit)
        return conflict("Identity limit reached.");
    }
    const attempt = await db.query(
      `INSERT INTO tottyn_mail.server_attempts(id,actor_id,server_id,revision,identity_id,scope_id,fingerprint)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
      [key, actor, id, server.revision, grant.identity_id, scope, fingerprint],
    );
    if (!attempt.rowCount)
      return conflict(
        "Key already in use or test still pending. Check history.",
      );
    await db.query(
      `INSERT INTO tottyn_mail.server_daily_usage(server_id,usage_day,reserved)
      VALUES($1,(now() AT TIME ZONE 'UTC')::date,1)
      ON CONFLICT(server_id,usage_day) DO UPDATE SET reserved=tottyn_mail.server_daily_usage.reserved+1`,
      [id],
    );
    await db.query(
      `UPDATE tottyn_mail.server_apis SET next_test_at=clock_timestamp()+$2*interval '1 second' WHERE id=$1`,
      [id, randomInt(settings.cooldown_min, settings.cooldown_max + 1)],
    );
    await db.query(
      `INSERT INTO tottyn_mail.server_config_audit(actor_id,action,server_id) VALUES($1,'test confirmed',$2)`,
      [actor, id],
    );
    return { server, stamp, grant };
  });
  if (result.status !== undefined) return result;
  // The durable uncertain record precedes the only network write. Never replay it.
  const reply = await provider(result.server, {
    key,
    scope: result.grant,
    stamp: result.stamp,
    fingerprint,
  });
  const failed = "problem" in reply;
  const state = failed
    ? reply.rejected
      ? "failed"
      : "uncertain"
    : reply.status === "processing"
      ? "processing"
      : "queued";
  const providerId = failed ? null : reply.id;
  const problem = failed ? reply.problem : null;
  await transaction(async (db) => {
    const {
      rows: [row],
    } = await db.query(
      `UPDATE tottyn_mail.server_attempts SET
      provider_id=$2, state=$3, problem=$4, accounting=$5,
      accepted_at=CASE WHEN $2::uuid IS NOT NULL THEN now() END,
      next_check=CASE WHEN $2::uuid IS NOT NULL THEN now() END
      WHERE id=$1 AND accounting='reserved' RETURNING usage_day::text AS day`,
      [
        key,
        providerId,
        state,
        problem,
        failed ? (reply.rejected ? "released" : "reserved") : "charged",
      ],
    );
    if (row && state !== "uncertain")
      await db.query(
        `UPDATE tottyn_mail.server_daily_usage SET reserved=reserved-1,sent=sent+$3
      WHERE server_id=$1 AND usage_day=$2`,
        [id, row.day, failed ? 0 : 1],
      );
  });
  return {
    status: failed ? 502 : reply.duplicate ? 200 : 202,
    body: {
      id: key,
      providerId,
      state,
      problem,
      duplicate: !failed && reply.duplicate,
      ...(failed
        ? {
            error: {
              message:
                problem +
                (state === "uncertain" ? ". Needs review. Do not resend." : ""),
            },
          }
        : {}),
    },
  };
}
