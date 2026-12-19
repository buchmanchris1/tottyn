import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { credentials, provider, advance, terminal } from "./bmailer-client.ts";
import { transaction } from "./bmailer-tests.ts";
import { postgres } from "./connections.ts";
import { log } from "../utils/logger.ts";

export async function syncOne(serverId?: string, attemptId?: string) {
  const lease = randomUUID();
  const {
    rows: [job],
  } = await postgres.query(
    `WITH candidate AS (
    SELECT id FROM tottyn_mail.server_attempts WHERE provider_id IS NOT NULL AND next_check IS NOT NULL
    AND (next_check<=now() OR ($1::uuid IS NOT NULL AND lease IS NULL))
    AND ($1::uuid IS NULL OR (server_id=$1 AND id=$2))
    ORDER BY next_check LIMIT 1 FOR UPDATE SKIP LOCKED)
    UPDATE tottyn_mail.server_attempts m SET lease=$3,next_check=now()+interval '60 seconds'
    FROM candidate c WHERE m.id=c.id RETURNING m.*`,
    [serverId, attemptId, lease],
  );
  if (!job) return false;
  const {
    rows: [server],
  } = await postgres.query(
    "SELECT id,api FROM tottyn_mail.server_apis WHERE id=$1 AND revision=$2",
    [job.server_id, job.revision],
  );
  const auth = server && credentials(server);
  const response = auth?.submit
    ? await provider(server, { id: job.provider_id })
    : { problem: "Configuration changed. Needs review." };
  await transaction(async (db) => {
    const {
      rows: [current],
    } = await db.query(
      `SELECT m.*,a.revision AS active_revision FROM tottyn_mail.server_attempts m
      JOIN tottyn_mail.server_apis a ON a.id=m.server_id WHERE m.id=$1 AND lease=$2 FOR UPDATE OF m FOR SHARE OF a`,
      [job.id, lease],
    );
    if (!current) return;
    const stale = current.revision !== current.active_revision;
    if (stale || "problem" in response) {
      await db.query(
        `UPDATE tottyn_mail.server_attempts SET lease=NULL,problem=$2,checked_at=now(),
        next_check=now()+interval '5 minutes' WHERE id=$1`,
        [
          job.id,
          stale
            ? "Configuration changed. Needs review."
            : "problem" in response
              ? response.problem
              : null,
        ],
      );
      return;
    }
    const outdated =
      current.provider_updated &&
      current.provider_updated.toISOString() > response.updated!;
    const state = outdated
      ? current.state
      : advance(current.state, response.status);
    await db.query(
      `INSERT INTO tottyn_mail.server_events(attempt_id,state,occurred_at)
      SELECT $1,status,stamp FROM jsonb_to_recordset($2::jsonb) AS events(status text,stamp timestamptz)
      ON CONFLICT DO NOTHING`,
      [
        job.id,
        JSON.stringify(
          response.events.map((e) => ({
            status: e.status,
            stamp: e.timestamp,
          })),
        ),
      ],
    );
    await db.query(
      `UPDATE tottyn_mail.server_attempts SET lease=NULL,problem=NULL,state=$2,
      provider_created=coalesce(provider_created,$3),provider_updated=greatest(provider_updated,$4),
      checked_at=now(),next_check=CASE WHEN NOT $5::boolean THEN now()+interval '30 seconds' END WHERE id=$1`,
      [job.id, state, response.created, response.updated, terminal(state)],
    );
    if (state === "bounced")
      await db.query(
        `INSERT INTO tottyn_mail.server_suppressions(email,reason)
      SELECT recipient,'bounced' FROM tottyn_mail.server_test_scopes WHERE id=$1 ON CONFLICT DO NOTHING`,
        [job.scope_id],
      );
  });
  return true;
}

export async function runStatusWorker(signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      for (let i = 0; i < 8 && !signal.aborted; i++)
        if (!(await syncOne())) break;
    } catch {
      log("error", "bmailer_sync_failed");
    }
    try {
      await delay(5000, undefined, { signal });
    } catch (error) {
      if (!signal.aborted) throw error;
    }
  }
}
