import { createHash, randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { postgres, redis } from "../services/connections.ts";
import { lookupCase, validCorrespondentEmail } from "../services/tsdr.ts";
import { cleanText } from "../services/identity.ts";
import { session } from "./auth.ts";

function fail(res: Response, status: number, message: string, fields?: string[]) {
  return res.status(status).json({ error: { message, fields } });
}

export const scraperRouter = Router();
scraperRouter.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const active = await session(req);
  if (!active) return fail(res, 401, "Please log in.");
  if (active.role !== "Admin" && active.role !== "Tester") return fail(res, 403, "Administrator or tester access is required.");
  next();
});

scraperRouter.get("/batch", async (_req, res) => {
  const { rows: [snapshot] } = await postgres.query(
    `SELECT id, file_name AS "fileName", state, total, matched, filtered, review, failed,
     cardinality(pending) AS remaining, (lease_until > now()) IS TRUE AS active,
     floor(active_seconds + COALESCE(GREATEST(0, extract(epoch FROM (now()-running_since))), 0))::integer AS elapsed,
     ARRAY(SELECT jsonb_build_object('serialNumber', r.serial_number, 'reason', r.reason)
       FROM tottyn_scraper.review r WHERE r.batch_id=b.id ORDER BY r.serial_number) AS records
     FROM tottyn_scraper.batch b`,
  );
  if (!snapshot) return res.json({ batch: null, review: [] });
  const { records, ...batch } = snapshot;
  return res.json({ batch, review: records });
});

scraperRouter.get("/leads", async (_req, res) => {
  const { rows } = await postgres.query(
    `SELECT jsonb_build_object(
       'serialNumber', serial_number,
       'correspondentName', details->'correspondentName',
       'correspondentEmail', details->'correspondentEmail',
       'correspondentEmails', contact.emails,
       'correspondentPhone', details->'correspondentPhone',
       'correspondentAddress', details->'correspondentAddress',
       'source', coalesce(details->>'source','unknown'),
       'serverEligibility', (SELECT jsonb_object_agg(email, tottyn_mail.server_recipient_eligibility(email))
         FROM jsonb_array_elements_text(contact.emails) AS email WHERE email IS NOT NULL),
       'emailProvider', email_provider,
       'emailProviders', ARRAY(
         SELECT DISTINCT tottyn_scraper.email_provider_for(email)
         FROM jsonb_array_elements_text(contact.emails) AS email ORDER BY 1
       )
     ) AS details FROM tottyn_scraper.leads
     CROSS JOIN LATERAL (
       SELECT COALESCE(details->'correspondentEmails',
         CASE WHEN NULLIF(details->>'correspondentEmail', '') IS NOT NULL
           THEN jsonb_build_array(details->>'correspondentEmail') ELSE '[]'::jsonb END) AS emails
     ) AS contact
     ORDER BY added_at, serial_number`,
  );
  const { rows: [batch] } = await postgres.query<{ id: string; state: string }>(
    "SELECT id, state FROM tottyn_scraper.batch",
  );
  res.json({ leads: rows.map(({ details }) => details), canFlush: batch ? batch.state === "complete" : rows.length > 0 });
});

scraperRouter.post("/leads", async (req, res) => {
  const input = req.body?.leads;
  if (!Array.isArray(input) || input.length < 1 || input.length > 500) return fail(res, 422, "Upload between 1 and 500 lead rows.");
  const leads: { serialNumber: string; details: Record<string, unknown> }[] = [];
  const serials = new Set<string>();
  for (const row of input) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return fail(res, 422, "The workbook contains an invalid row.");
    const serialNumber = cleanText(row.serialNumber, 100);
    const correspondentName = cleanText(row.correspondentName, 200);
    const correspondentPhone = cleanText(row.correspondentPhone, 50);
    const correspondentAddress = cleanText(row.correspondentAddress, 1000);
    const rawEmails: unknown[] = Array.isArray(row.correspondentEmails) ? row.correspondentEmails : [];
    const normalizedEmails = rawEmails
      .filter((email: unknown): email is string => typeof email === "string")
      .map((email: string) => cleanText(email, 254).toLowerCase())
      .filter((email: string): email is string => Boolean(email));
    const correspondentEmails = [...new Set(normalizedEmails)];
    if (!serialNumber || /[\r\n\u0000-\u001f]/.test(serialNumber) || serials.has(serialNumber)) return fail(res, 422, "Serial numbers must be present and unique within the workbook.");
    if (!correspondentName || rawEmails.length < 1 || !correspondentEmails.length || correspondentEmails.length > 50 || !correspondentEmails.every(validCorrespondentEmail)) return fail(res, 422, `Row ${leads.length + 2} needs a name and at least one valid email address.`);
    if (typeof row.correspondentPhone !== "string" || row.correspondentPhone.length > 50 || typeof row.correspondentAddress !== "string" || row.correspondentAddress.length > 1000) return fail(res, 422, `Row ${leads.length + 2} has a phone or address that is too long.`);
    serials.add(serialNumber);
    leads.push({ serialNumber, details: { serialNumber, correspondentName, correspondentEmail: correspondentEmails[0], correspondentEmails, correspondentPhone: correspondentPhone || null, correspondentAddress, source: "excel_upload" } });
  }
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE tottyn_scraper.leads IN SHARE ROW EXCLUSIVE MODE");
    const { rows: conflicts } = await client.query("SELECT serial_number FROM tottyn_scraper.leads WHERE serial_number=ANY($1::text[])", [[...serials]]);
    if (conflicts.length) { await client.query("ROLLBACK"); return fail(res, 409, `Serial number ${conflicts[0].serial_number} already exists in the lead pool. No rows were added.`); }
    const { rowCount } = await client.query(`INSERT INTO tottyn_scraper.leads(serial_number,details)
      SELECT item->>'serialNumber',item->'details' FROM jsonb_array_elements($1::jsonb) item`, [JSON.stringify(leads.map(({serialNumber,details})=>({serialNumber,details})))]);
    await client.query("COMMIT");
    return res.status(201).json({ added: rowCount });
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
});

const flushDelayMs = 10000;
type ResetScope = "leads" | "scraper";
type ResetBatch = { id: string; state: string; active: boolean };
const resetBatchSql = "SELECT id, state, (lease_until > now()) IS TRUE AS active FROM tottyn_scraper.batch";
const bulkBusySql = `SELECT 1 FROM tottyn_mail.bulk_runs WHERE status='running'
  UNION ALL SELECT 1 FROM tottyn_mail.bulk_recipients WHERE status='sending' LIMIT 1`;
const canReset = (batch: ResetBatch | undefined) =>
  !batch || (!batch.active && ["complete", "ready", "stopped"].includes(batch.state));
const flushKey = (authorization: string, ticket: string) =>
  `tottyn:flush:${createHash("sha256").update(authorization).digest("hex")}:${ticket}`;

scraperRouter.post("/flush", async (req, res) => {
  const scope = req.body?.scope ?? "leads";
  if (scope !== "leads" && scope !== "scraper") return fail(res, 400, "Invalid reset request.");
  const { rows: [batch] } = await postgres.query<ResetBatch>(
    resetBatchSql,
  );
  if (!canReset(batch)) return fail(res, 409, "Pause scraping and wait for the current record before resetting.");
  if (scope === "leads" && (await postgres.query(bulkBusySql)).rowCount) {
    return fail(res, 409, "Pause bulk sending and wait for in-flight sends before resetting.");
  }
  const ticket = randomUUID();
  await redis.set(flushKey(req.get("authorization") ?? "", ticket),
    JSON.stringify({ batchId: batch?.id ?? null, scope, availableAt: Date.now() + flushDelayMs }), "EX", 120);
  return res.json({ ticket, waitMs: flushDelayMs });
});

scraperRouter.delete("/flush", async (req, res) => {
  const { ticket } = req.body ?? {};
  if (typeof ticket !== "string" || !/^[a-f0-9-]{36}$/.test(ticket)) {
    return fail(res, 400, "Open the reset confirmation again.");
  }
  const key = flushKey(req.get("authorization") ?? "", ticket);
  const stored = await redis.get(key);
  if (!stored) return fail(res, 409, "The reset confirmation expired. Open it again.");
  const confirmation: { batchId: string | null; scope?: ResetScope; availableAt: number } = JSON.parse(stored);
  const scope = confirmation.scope ?? "leads";
  if (Date.now() < confirmation.availableAt) return fail(res, 409, "Wait for the confirmation countdown.");
  if (!(await redis.getdel(key))) return fail(res, 409, "The reset confirmation has already been used.");

  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE tottyn_scraper.batch, tottyn_scraper.review IN SHARE ROW EXCLUSIVE MODE");
    if (scope === "leads") {
      await client.query("LOCK TABLE tottyn_mail.bulk_runs, tottyn_mail.bulk_recipients IN EXCLUSIVE MODE");
    }
    const { rows: [batch] } = await client.query<ResetBatch>(
      resetBatchSql,
    );
    if (!canReset(batch) || (batch?.id ?? null) !== confirmation.batchId) {
      await client.query("ROLLBACK");
      return fail(res, 409, "The scraping batch changed. Reopen the reset confirmation when available.");
    }
    if (scope === "leads" && (await client.query(bulkBusySql)).rowCount) {
      await client.query("ROLLBACK");
      return fail(res, 409, "Pause bulk sending and wait for in-flight sends before resetting.");
    }
    await client.query("DELETE FROM tottyn_scraper.review");
    await client.query("DELETE FROM tottyn_scraper.batch");
    await client.query("DELETE FROM tottyn_notifications.items WHERE event_key LIKE 'scraper:%'");
    if (scope === "leads") {
      await client.query("DELETE FROM tottyn_mail.bulk_runs");
      await client.query("DELETE FROM tottyn_scraper.leads");
      await client.query("DELETE FROM tottyn_notifications.items WHERE event_key LIKE 'bmailer:%'");
    }
    await client.query("COMMIT");
    return res.sendStatus(204);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

scraperRouter.patch("/review", async (req, res) => {
  const { batchId, serialNumber, action } = req.body ?? {};
  if (typeof batchId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(batchId)
      || typeof serialNumber !== "string" || !/^\d{8}$/.test(serialNumber)
      || (action !== "accept" && action !== "reject" && action !== "retry" && action !== "preview")) {
    return fail(res, 400, "Invalid review action.");
  }
  const keys = [batchId, serialNumber];
  const existing = await postgres.query(
    "SELECT 1 FROM tottyn_scraper.review WHERE batch_id=$1 AND serial_number=$2", keys,
  );
  if (!existing.rowCount) return fail(res, 409, "This record is no longer awaiting review.");

  const result = action === "retry" || action === "preview" ? await lookupCase(redis, serialNumber) : null;
  if (result?.state === "retry") {
    res.set("Retry-After", String(Math.ceil(result.delay / 1000)));
    return fail(res, result.countAttempt ? 503 : 429, "USPTO lookup is temporarily unavailable. Try again shortly.");
  }
  if (action === "preview" && result?.state !== "filtered") {
    return res.json(result?.state === "matched" ? result.lead : result?.state === "review" ? result.draft ?? {} : {});
  }

  if (action === "retry" && (result?.state === "review" || result?.state === "failed")) {
    const updated = await postgres.query(
      "UPDATE tottyn_scraper.review SET reason=$3 WHERE batch_id=$1 AND serial_number=$2", [...keys, result.reason],
    );
    return updated.rowCount ? res.json({ outcome: result.state, reason: result.reason })
      : fail(res, 409, "This record is no longer awaiting review.");
  }

  let lead = result?.state === "matched" ? result.lead : null;
  if (action === "accept") {
    const input = req.body.contact ?? {};
    const correspondentName = cleanText(input.correspondentName, 200);
    const correspondentEmails = [...new Set(cleanText(input.correspondentEmail, 16000)
      .toLowerCase().split(/[\s,;]+/).filter(Boolean))];
    const correspondentPhone = cleanText(input.correspondentPhone, 50);
    const correspondentAddress = cleanText(input.correspondentAddress, 1000);
    const fields = [];
    if (!correspondentName) fields.push("correspondentName");
    if (!correspondentEmails.length || !correspondentEmails.every(validCorrespondentEmail)) fields.push("correspondentEmail");
    if (input.correspondentPhone && !correspondentPhone) fields.push("correspondentPhone");
    if (input.correspondentAddress && !correspondentAddress) fields.push("correspondentAddress");
    if (fields.length) {
      return fail(res, 422, "Enter a name and at least one valid email address.", fields);
    }
    lead = { source: "manual_review", serialNumber, correspondentName, correspondentEmail: correspondentEmails[0],
      correspondentEmails, correspondentPhone: correspondentPhone || null, correspondentAddress };
  }
  const resolved = await postgres.query(
    `WITH locked_batch AS MATERIALIZED (
       SELECT id, review, failed FROM tottyn_scraper.batch WHERE id=$1 FOR UPDATE
     ), removed AS (
       DELETE FROM tottyn_scraper.review r USING locked_batch b
       WHERE r.batch_id=b.id AND serial_number=$2
         AND (NOT $5::boolean OR reason NOT IN (
           'An attorney is listed for this case.',
           'The listed attorney name also appears as an owner. Check the case manually.'
         )) RETURNING serial_number, b.id AS batch_id,
           b.failed > 0 AND (b.review = 0 OR COALESCE(r.initially_failed, false)) AS from_failed
     ), updated_batch AS (
       UPDATE tottyn_scraper.batch b SET
         matched=b.matched + CASE WHEN $3::jsonb IS NOT NULL THEN 1 ELSE 0 END,
         filtered=b.filtered + CASE WHEN $3::jsonb IS NULL THEN 1 ELSE 0 END,
         failed=GREATEST(0, b.failed - r.from_failed::integer),
         review=GREATEST(0, b.review - (NOT r.from_failed)::integer)
       FROM removed r WHERE b.id=r.batch_id
     ), saved AS (
       INSERT INTO tottyn_scraper.leads(serial_number,details)
       SELECT serial_number,$3::jsonb FROM removed WHERE $3::jsonb IS NOT NULL
       ON CONFLICT (serial_number) DO UPDATE SET details=excluded.details
     ), rejected AS (
       DELETE FROM tottyn_scraper.leads l USING removed
       WHERE $4::boolean AND l.serial_number=removed.serial_number
     ) SELECT serial_number FROM removed`, [...keys, lead, result?.state === "filtered", action === "accept"],
  );
  if (!resolved.rowCount) return fail(res, 409, "This record has changed or is ineligible. Retry the lookup for the latest result.");
  if (result?.state === "filtered") return res.json({ outcome: "rejected", reason: "Record rejected. An attorney is listed." });
  if (result?.state === "matched") return res.json({ outcome: "accepted", reason: "Lead added to the pool." });
  return res.sendStatus(204);
});

scraperRouter.post("/batch", async (req, res) => {
  const { fileName, serials } = req.body ?? {};
  if (typeof fileName !== "string" || fileName.length > 255 || !/\.xlsx$/i.test(fileName)
      || !Array.isArray(serials) || serials.length < 1 || serials.length > 500
      || !serials.every((serial: unknown) => typeof serial === "string" && /^\d{8}$/.test(serial))) {
    return fail(res, 400, "Choose an .xlsx workbook with 1–500 eight-digit serial numbers.");
  }
  const pending = [...new Set(serials)];
  const { rowCount } = await postgres.query(
    `WITH replaced AS (
       INSERT INTO tottyn_scraper.batch AS b(id,file_name,state,pending,total)
       VALUES ($1,$2,'ready',$3,$4)
       ON CONFLICT (singleton) DO UPDATE SET id=excluded.id,file_name=excluded.file_name,state='ready',
         pending=excluded.pending,total=excluded.total,matched=0,filtered=0,review=0,failed=0,
         attempts=0,created_at=now(),started_at=NULL,finished_at=NULL,active_seconds=0,running_since=NULL,
         available_at=now(),lease=NULL,lease_until=NULL
       WHERE b.state IN ('ready','complete') RETURNING id
     ), cleanup AS (
       DELETE FROM tottyn_scraper.review r USING replaced WHERE r.batch_id<>replaced.id
     ), old_notifications AS (
       DELETE FROM tottyn_notifications.items n USING replaced WHERE n.event_key LIKE 'scraper:%'
     ) SELECT id FROM replaced`, [randomUUID(), fileName, pending, pending.length],
  );
  return rowCount ? res.sendStatus(204) : fail(res, 409, "Finish the current batch before uploading another file.");
});

scraperRouter.patch("/batch", async (req, res) => {
  const { id, action } = req.body ?? {};
  const transitions = { start: ["ready", "running"], stop: ["running", "stopped"], resume: ["stopped", "running"] } as const;
  if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
      || typeof action !== "string" || !Object.hasOwn(transitions, action)) {
    return fail(res, 400, "Invalid batch action.");
  }
  const [previous, next] = transitions[action as keyof typeof transitions];
  const { rowCount } = await postgres.query(
    `UPDATE tottyn_scraper.batch SET state=$3, started_at=COALESCE(started_at,now()),
       active_seconds=active_seconds + COALESCE(GREATEST(0, extract(epoch FROM (now()-running_since))), 0),
       running_since=CASE WHEN $3='running' THEN now() ELSE NULL END
     WHERE id=$1 AND state=$2`, [id, previous, next],
  );
  return rowCount ? res.sendStatus(204) : fail(res, 409, "The batch changed. Try again.");
});

scraperRouter.delete("/batch", async (req, res) => {
  const { rowCount } = await postgres.query(
    `WITH removed AS (
       DELETE FROM tottyn_scraper.batch WHERE id::text=$1 AND state='ready' RETURNING id
     ), detached AS (
       UPDATE tottyn_scraper.batch SET file_name=''
       WHERE id::text=$1 AND state='complete' AND file_name<>'' RETURNING id
     )
     SELECT id FROM removed UNION ALL SELECT id FROM detached`, [req.body?.id ?? ""],
  );
  return rowCount ? res.sendStatus(204) : fail(res, 409, "The workbook can be removed before scraping starts or after it completes.");
});
