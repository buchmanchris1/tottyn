import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import type { Redis } from "ioredis";
import { postgres } from "./connections.ts";
import { lookupCase } from "./tsdr.ts";
import { log } from "../utils/logger.ts";

export async function runScraper(redis: Redis, signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      await processNext(redis);
    } catch {
      log("error", "scraper_worker_iteration_failed");
    }
    await setTimeout(2000, undefined, { signal }).catch(() => {});
  }
}

async function processNext(redis: Redis) {
  const lease = randomUUID();
  const { rows: [job] } = await postgres.query<{ id: string; serial: string; attempts: number }>(
    `UPDATE tottyn_scraper.batch SET lease=$1, lease_until=now()+interval '45 seconds'
     WHERE state='running' AND available_at<=now() AND (lease_until IS NULL OR lease_until<=now())
     RETURNING id, pending[1] AS serial, attempts`, [lease],
  );
  if (!job) return;
  let result = await lookupCase(redis, job.serial);
  if (result.state === "retry") {
    if (!result.countAttempt || job.attempts < 2) {
      await postgres.query(
        `UPDATE tottyn_scraper.batch SET lease=NULL, lease_until=NULL,
         available_at=now()+($2::double precision * interval '1 millisecond'), attempts=attempts+$3
         WHERE lease=$1`, [lease, result.delay, Number(result.countAttempt)],
      );
      return;
    }
    result = { state: "failed", reason: "USPTO lookup failed after three attempts." };
  }
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    const update = await client.query(
      `UPDATE tottyn_scraper.batch SET pending=pending[2:], lease=NULL, lease_until=NULL, attempts=0,
         matched=matched+$2, filtered=filtered+$3, review=review+$4, failed=failed+$5,
         state=CASE WHEN cardinality(pending)=1 THEN 'complete' ELSE state END,
         active_seconds=active_seconds + CASE WHEN cardinality(pending)=1
           THEN COALESCE(GREATEST(0, extract(epoch FROM (now()-running_since))), 0) ELSE 0 END,
         running_since=CASE WHEN cardinality(pending)=1 THEN NULL ELSE running_since END,
         finished_at=CASE WHEN cardinality(pending)=1 THEN now() ELSE NULL END
       WHERE lease=$1`,
      [lease, Number(result.state === "matched"), Number(result.state === "filtered"),
        Number(result.state === "review"), Number(result.state === "failed")],
    );
    if (update.rowCount && result.state === "matched") {
      await client.query(
        `INSERT INTO tottyn_scraper.leads(serial_number, details) VALUES ($1,$2)
         ON CONFLICT (serial_number) DO UPDATE SET details=excluded.details`, [job.serial, result.lead],
      );
    }
    if (update.rowCount && (result.state === "filtered" || result.state === "review")) {
      await client.query("DELETE FROM tottyn_scraper.leads WHERE serial_number=$1", [job.serial]);
    }
    if (update.rowCount && (result.state === "review" || result.state === "failed")) {
      await client.query(
        "INSERT INTO tottyn_scraper.review(batch_id,serial_number,reason,initially_failed) VALUES ($1,$2,$3,$4)",
        [job.id, job.serial, result.reason, result.state === "failed"],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
