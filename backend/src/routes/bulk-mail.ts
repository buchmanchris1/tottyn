import { bulkMailPolicy } from "../services/bulk-mail-policy.ts";
import { createHash, randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { postgres, redis } from "../services/connections.ts";
import { bulkRecipientCounts, notifyBulkMail } from "../services/bulk-mail-notifications.ts";
import { mailboxKey } from "../services/mailboxes.ts";
import { renderTemplateEmail } from "../services/template-html.ts";
import { session } from "./auth.ts";

export const bulkMailRouter = Router();
const fail = (res: Response, status: number, message: string) => res.status(status).json({ error: { message } });
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const poolEmails = `CASE WHEN jsonb_typeof(details->'correspondentEmails')='array'
  THEN details->'correspondentEmails' ELSE jsonb_build_array(details->>'correspondentEmail') END`;
const normalizedEmails = `ARRAY(
  SELECT lower(btrim(value #>> '{}')) AS email
  FROM jsonb_array_elements(${poolEmails}) WITH ORDINALITY AS addresses(value, position)
  WHERE jsonb_typeof(value)='string' AND btrim(value #>> '{}') ~* $1
  GROUP BY 1 ORDER BY min(position)
)`;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const resetDelayMs = 10000;
const resetKey = (authorization: string, ticket: string) =>
  `tottyn:bmailer-reset:${createHash("sha256").update(authorization).digest("hex")}:${ticket}`;

bulkMailRouter.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const active = await session(req);
  if (!active) return fail(res, 401, "Please log in.");
  if (active.role !== "Admin" && active.role !== "Tester") return fail(res, 403, "Administrator or tester access is required.");
  next();
});

bulkMailRouter.get("/", async (_req, res) => {
  const [{ rows: [quota] }, { rows: pool }, { rows: [run] }, { rows: review }] = await Promise.all([
    postgres.query(`SELECT s.daily_limit * count(a.id)::int AS limit,
      ((SELECT count(*) FROM tottyn_mail.sends WHERE status='sent' AND created_at>=date_trunc('day',now()))+
       (SELECT count(*) FROM tottyn_mail.tests WHERE status='passed' AND ledger_send_id IS NULL AND queued_at>=date_trunc('day',now())))::int AS sent,
      (SELECT count(*)::int FROM tottyn_mail.sends WHERE status IN ('sending','unknown') AND created_at>=date_trunc('day',now())) AS in_flight,
      (SELECT count(*)::int FROM tottyn_mail.tests WHERE queued_at>=date_trunc('day',now()) AND (status='queued' OR (ledger_send_id IS NULL AND status IN ('sending','unknown')))) AS tests,
      (SELECT count(*)::int FROM tottyn_mail.bulk_recipients WHERE status='queued') AS reserved
      FROM tottyn_mail.settings s LEFT JOIN tottyn_mail.accounts a ON true GROUP BY s.daily_limit`),
    postgres.query(`SELECT count(*)::int AS leads, COALESCE(sum(cardinality(${normalizedEmails})),0)::int AS recipients
      FROM tottyn_scraper.leads`, [emailPattern.source.replace("(?:", "(")]),
    postgres.query(`SELECT id,mode,status,target,sent_count AS sent,failed_count AS failed,campaigns,
      (active_seconds + COALESCE(GREATEST(0, extract(epoch FROM clock_timestamp() - running_since)), 0)) * 1000 AS "elapsedMs",
      (SELECT count(*)::int FROM tottyn_mail.bulk_recipients r WHERE r.run_id=bulk_runs.id AND r.status IN ('queued','sending')) AS remaining,
      (SELECT count(*)::int FROM tottyn_mail.bulk_recipients r WHERE r.run_id=bulk_runs.id AND r.status='sending') AS "inFlight",
      (SELECT count(*)::int FROM tottyn_mail.bulk_recipients r WHERE r.run_id=bulk_runs.id AND r.status='review') AS "needsReview"
      FROM tottyn_mail.bulk_runs ORDER BY (status IN ('running','paused')) DESC,started_at DESC LIMIT 1`),
    postgres.query(`SELECT id,run_id AS "runId",lead_serial_number AS "serialNumber",recipient,campaign_index AS "campaignIndex",message,
      (SELECT details->>'correspondentName' FROM tottyn_scraper.leads l WHERE l.serial_number=lead_serial_number) AS "correspondentName"
      FROM tottyn_mail.bulk_recipients WHERE status='review' ORDER BY created_at DESC LIMIT 100`),
  ]);
  // Earlier sends stored generic troubleshooting advice without the provider reply.
  for (const record of review) {
    if (typeof record.message === "string") {
      record.message = record.message.replace(
        /^(SMTP \d{3}(?: [45]\.\d+\.\d+)? rejected the message\.) Check content, size and provider policies\.$/,
        "$1 The original provider explanation was not saved.",
      );
    }
  }
  const { rows: mailboxes } = await postgres.query(`
    SELECT a.id, a.name, a.provider,
      count(*) FILTER (WHERE r.status='queued')::int AS queued,
      count(*) FILTER (WHERE r.status='sending')::int AS sending,
      count(*) FILTER (WHERE r.status='sent')::int AS sent,
      count(*) FILTER (WHERE r.status='review')::int AS review
    FROM tottyn_mail.accounts a
    LEFT JOIN tottyn_mail.bulk_recipients r ON r.account_id=a.id AND r.run_id=$1
    GROUP BY a.id ORDER BY a.name,a.id`, [run?.id ?? null]);
  const used = quota.sent + quota.in_flight + quota.tests + quota.reserved;
  res.json({ deliveryHold: bulkMailPolicy.deliveryHold, mailboxes, pool: pool[0], quota: { sent: quota.sent, limit: quota.limit, remaining: Math.max(0, quota.limit-used) }, run: run ?? null, review });
});

bulkMailRouter.post("/reset", async (req, res) => {
  const { rows: [run] } = await postgres.query<{ id: string; status: string }>(
    "SELECT id,status FROM tottyn_mail.bulk_runs ORDER BY (status IN ('running','paused')) DESC,started_at DESC LIMIT 1",
  );
  if (!run || !["paused", "completed"].includes(run.status)) return fail(res, 409, "Pause the bulk run before resetting it.");
  const ticket = randomUUID();
  await redis.set(resetKey(req.get("authorization") ?? "", ticket),
    JSON.stringify({ runId: run.id, availableAt: Date.now() + resetDelayMs }), "EX", 120);
  return res.json({ ticket, waitMs: resetDelayMs });
});

bulkMailRouter.delete("/reset", async (req, res) => {
  const { ticket } = req.body ?? {};
  if (typeof ticket !== "string" || !uuid.test(ticket)) return fail(res, 400, "Open the reset confirmation again.");
  const key = resetKey(req.get("authorization") ?? "", ticket);
  const stored = await redis.get(key);
  if (!stored) return fail(res, 409, "The reset confirmation expired. Open it again.");
  const confirmation: { runId: string; availableAt: number } = JSON.parse(stored);
  if (Date.now() < confirmation.availableAt) return fail(res, 409, "Wait for the confirmation countdown.");
  if (!(await redis.getdel(key))) return fail(res, 409, "The reset confirmation has already been used.");

  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE tottyn_mail.bulk_runs, tottyn_mail.bulk_recipients IN EXCLUSIVE MODE");
    const { rows: [run] } = await client.query<{ id: string; status: string }>(
      "SELECT id,status FROM tottyn_mail.bulk_runs ORDER BY (status IN ('running','paused')) DESC,started_at DESC LIMIT 1 FOR UPDATE",
    );
    if (!run || run.id !== confirmation.runId || !["paused", "completed"].includes(run.status)) {
      await client.query("ROLLBACK");
      return fail(res, 409, "The bulk run changed. Pause it before resetting.");
    }
    if ((await client.query("SELECT 1 FROM tottyn_mail.bulk_recipients WHERE status='sending' LIMIT 1")).rowCount) {
      await client.query("ROLLBACK");
      return fail(res, 409, "Wait for in-flight sends to finish before resetting.");
    }
    await client.query("DELETE FROM tottyn_mail.bulk_runs");
    await client.query("DELETE FROM tottyn_notifications.items WHERE event_key LIKE 'bmailer:%'");
    await client.query("COMMIT");
    return res.sendStatus(204);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

bulkMailRouter.post("/run", async (req, res) => {
  const hold = bulkMailPolicy.deliveryHold;
  if (hold) return fail(res, 409, hold);
  if (!mailboxKey()) return fail(res,503,"Mailbox sending is unavailable. Configure SMTP encryption in the backend.");
  const input = req.body ?? {};
  const mode = input.mode;
  const campaigns = input.campaigns;
  if (!["single", "multiple"].includes(mode) || !Array.isArray(campaigns) || campaigns.length < (mode === "multiple" ? 2 : 1) || campaigns.length > 20) return fail(res, 422, "Choose valid campaign settings.");
  if (campaigns.some((c: any) => !c || ![c.profile,c.template,c.senderName,c.subject].every((id:unknown)=>typeof id==="string"&&uuid.test(id)))) return fail(res, 422, "Complete each campaign's profile, template, sender name, and subject.");
  if (mode === "multiple" && campaigns.some((c:any,i:number)=>c.remaining&&i!==campaigns.length-1)) return fail(res,422,"Only the last campaign can use the remaining recipient emails.");
  const allocations = mode === "multiple"
    ? campaigns.map((campaign) => campaign.remaining ? null : Number(campaign.target))
    : [];
  if (allocations.some((count) => count !== null && (!Number.isSafeInteger(count) || count < 1))) {
    return fail(res, 422, "Enter a valid email count for every campaign.");
  }
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    const { rows: [settings] } = await client.query(`SELECT daily_limit FROM tottyn_mail.settings FOR UPDATE`);
    const { rows: [active] } = await client.query("SELECT EXISTS(SELECT 1 FROM tottyn_mail.bulk_runs WHERE status IN ('running','paused')) active");
    if (active.active) { await client.query("ROLLBACK"); return fail(res, 409, "A bulk campaign is already active."); }
    const { rows: [pendingReset] } = await client.query("SELECT EXISTS(SELECT 1 FROM tottyn_mail.bulk_runs WHERE status='completed') pending");
    if (pendingReset.pending) { await client.query("ROLLBACK"); return fail(res, 409, "Reset the completed bulk run before starting another."); }
    const { rows: accountRows } = await client.query(`SELECT a.id,
      (SELECT count(*) FROM tottyn_mail.sends s WHERE s.account_id=a.id AND s.created_at>=date_trunc('day',now()) AND s.status IN ('sending','sent','unknown'))::int used,
      (SELECT count(*) FROM tottyn_mail.tests t WHERE t.account_id=a.id AND t.queued_at>=date_trunc('day',now()) AND (t.status='queued' OR (t.ledger_send_id IS NULL AND t.status IN ('sending','passed','unknown'))))::int test_used,
      (SELECT count(*) FROM tottyn_mail.bulk_recipients r WHERE r.account_id=a.id AND r.status='queued')::int reserved
      FROM tottyn_mail.accounts a ORDER BY a.last_selected_at NULLS FIRST,id FOR UPDATE`);
    if (!accountRows.length) { await client.query("ROLLBACK"); return fail(res, 409, "Add and test an SMTP mailbox before starting a campaign."); }
    const { rows: leads } = await client.query<{ serial_number: string; details: Record<string, string>; emails: string[] }>(
      `SELECT serial_number, details, ${normalizedEmails} AS emails FROM tottyn_scraper.leads ORDER BY added_at,serial_number FOR UPDATE`,
      [emailPattern.source.replace("(?:", "(")],
    );
    const recipients = leads.flatMap((lead) => lead.emails.map((email) => ({ lead, email })));
    const fixedTotal = allocations.reduce<number>((sum, count) => sum + (count ?? 0), 0);
    const requested = mode === "multiple"
      ? allocations.at(-1) === null ? Math.max(fixedTotal, recipients.length) : fixedTotal
      : input.scope === "custom" ? input.target : recipients.length;
    if (!Number.isSafeInteger(requested) || requested < 1 || requested > recipients.length) { await client.query("ROLLBACK"); return fail(res, 422, `Requested count must be between 1 and ${recipients.length} available recipient emails.`); }
    if (allocations.at(-1) === null && fixedTotal >= recipients.length) {
      await client.query("ROLLBACK");
      return fail(res, 422, "Leave at least one recipient email for the last campaign.");
    }
    const remaining = Math.max(0, accountRows.reduce((sum:any, account:any) => sum + Math.max(0,settings.daily_limit-account.used-account.test_used-account.reserved),0));
    const target = Math.min(requested, remaining);
    if (!target) { await client.query("ROLLBACK"); return fail(res, 409, "The shared mailbox daily quota is full."); }
    const plan = recipients.slice(0, target);
    let unallocated = target;
    const campaignPlan = (mode === "single" ? campaigns.slice(0, 1) : campaigns).map((campaign, index) => {
      const count = Math.min(allocations[index] ?? unallocated, unallocated);
      unallocated -= count;
      return {
        profile: campaign.profile, template: campaign.template, senderName: campaign.senderName,
        subject: campaign.subject, target: count,
      };
    });
    const campaignSettings = [];
    for (const c of campaignPlan) {
      const { rows: [options] } = await client.query(`SELECT
        template.content AS template, subject.content AS subject, sender.name AS sender
        FROM tottyn_mail.profiles p
        JOIN tottyn_mail.profile_options template ON template.id=$2 AND template.kind='templates'
        JOIN tottyn_mail.profile_options subject ON subject.id=$3 AND subject.kind='subjects'
        JOIN tottyn_mail.profile_options sender ON sender.id=$4 AND sender.kind='sender-names'
        WHERE p.id=$1`, [c.profile, c.template, c.subject, c.senderName]);
      if (!options) { await client.query("ROLLBACK"); return fail(res,422,"A selected campaign option is no longer available."); }
      campaignSettings.push(options);
    }
    const runId = randomUUID();
    await client.query("INSERT INTO tottyn_mail.bulk_runs(id,mode,target,campaigns) VALUES($1,$2,$3,$4)", [runId, mode, target, JSON.stringify(campaignPlan)]);
    let campaignIndex = 0, campaignUsed = 0, accountCursor = 0;
    const accountSlots = accountRows.map((account:any) => Math.max(0,settings.daily_limit-account.used-account.test_used-account.reserved));
    const queuedRecipients = [];
    for (let i=0;i<plan.length;i++) {
      if (mode === "multiple") {
        while (campaignIndex < campaignPlan.length-1 && campaignUsed >= campaignPlan[campaignIndex].target) { campaignIndex++; campaignUsed=0; }
      }
      const {template,subject,sender} = campaignSettings[campaignIndex];
      const lead = plan[i].lead, email = plan[i].email;
      const values: Record<string,string> = { serialNo: lead.serial_number, serialNumber: lead.serial_number, correspondentName: lead.details.correspondentName ?? "", correspondentEmail: email, correspondentPhone: lead.details.correspondentPhone ?? "", correspondentAddress: lead.details.correspondentAddress ?? "" };
      const render = (text: string, defs: any[], html=false) => text.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_:string,key:string) => {
        if (!defs.some((d:any)=>d.key===key) && !Object.hasOwn(values,key)) throw new Error(`Template field ${key} is not available.`);
        const value=values[key]; if (value===undefined) throw new Error(`Template field ${key} is not available.`);
        return html ? value : value.replace(/[\r\n\u0000-\u001f\u007f]+/g," ");
      });
      let emailBody: ReturnType<typeof renderTemplateEmail>, subj:string;
      try {
        emailBody = renderTemplateEmail(template, (source) => render(source, template.fields ?? [], true));
        subj = render(subject.subject, subject.fields ?? []);
      }
      catch (error) { await client.query("ROLLBACK"); return fail(res,422,error instanceof Error?error.message:"Template rendering failed."); }
      if (!subj.trim() || subj.length>78 || emailBody.plainText.length>40000) { await client.query("ROLLBACK"); return fail(res,422,"A completed subject or email body exceeds its allowed length."); }
      const body = emailBody.html;
      let accountIndex = accountSlots.findIndex((slots:number,index:number) => index >= accountCursor && slots > 0);
      if (accountIndex < 0) accountIndex = accountSlots.findIndex((slots:number) => slots > 0);
      if (accountIndex < 0) { await client.query("ROLLBACK"); return fail(res,409,"A mailbox daily quota has filled while preparing this campaign."); }
      const account = accountRows[accountIndex]; accountSlots[accountIndex]--;
      accountCursor = (accountIndex + 1) % accountRows.length;
      queuedRecipients.push([lead.serial_number, account.id, email, campaignIndex, sender, subj, body]);
      campaignUsed++;
    }
    await client.query(`INSERT INTO tottyn_mail.bulk_recipients
      (run_id,lead_serial_number,account_id,recipient,campaign_index,sender_name,subject,body)
      SELECT $1, entry->>0, (entry->>1)::uuid, entry->>2, (entry->>3)::integer, entry->>4, entry->>5, entry->>6
      FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS queue(entry, position)
      ORDER BY position`, [runId, JSON.stringify(queuedRecipients)]);
    await notifyBulkMail(client, runId, "started", "Campaign started", "info", [
      ["Emails", target], ["Status", "Sending"],
    ]);
    await client.query("COMMIT");
    res.status(202).json({ id: runId, target, capped: target < requested });
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
});

bulkMailRouter.patch("/run/:id", async (req,res) => {
  const { action }=req.body??{};
  if (!['pause','resume','cancel'].includes(action)) return fail(res,400,"Invalid campaign action.");
  const runId = req.params.id;
  const hold = bulkMailPolicy.deliveryHold;
  if (action === "resume" && hold) return fail(res, 409, hold);
  const state = action === "pause" ? "paused" : action === "resume" ? "running" : "cancelled";
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query(
      `UPDATE tottyn_mail.bulk_runs SET status=$2,
       finished_at=CASE WHEN $2='cancelled' THEN clock_timestamp() ELSE finished_at END
       WHERE id=$1 AND status IN ('running','paused')`, [runId, state],
    );
    if (!rowCount) {
      await client.query("ROLLBACK");
      return fail(res, 409, "The campaign is no longer active.");
    }
    if (action === "cancel") {
      await client.query("UPDATE tottyn_mail.bulk_recipients SET status='cancelled' WHERE run_id=$1 AND status='queued'", [runId]);
    }
    const { sent, review, cancelled, queued, sending } = await bulkRecipientCounts(client, runId);
    const event = `${action}:${randomUUID()}`;
    if (action === "cancel") {
      await notifyBulkMail(client, runId, event, "Campaign cancelled", "warning", [
        ["Sent", sent], ["Not sent", cancelled], ["Needs review", review],
        ...(sending ? [["In progress", sending] as [string, number]] : []),
      ]);
    } else {
      const paused = action === "pause";
      await notifyBulkMail(client, runId, event, paused ? "Campaign paused" : "Campaign resumed",
        paused ? "warning" : "info", [["Remaining", queued + sending], ["Sent", sent]]);
    }
    await client.query("COMMIT");
    res.sendStatus(204);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

bulkMailRouter.post("/review/:id/retry", async(req,res)=>{
  const client = await postgres.connect();
  let rowCount = 0;
  try {
    await client.query("BEGIN");
    const { rows: [recipient] } = await client.query<{ id: string; ledger_status: string | null }>(
      `SELECT r.id::text,s.status AS ledger_status FROM tottyn_mail.bulk_recipients r
       LEFT JOIN tottyn_mail.sends s ON s.id=r.ledger_send_id
       WHERE r.id=$1 AND r.status='review' FOR UPDATE OF r`, [req.params.id]);
    if (!recipient) { await client.query("ROLLBACK"); return fail(res,409,"This email is no longer available to retry."); }
    if (recipient.ledger_status !== "failed") {
      await client.query("ROLLBACK");
      return fail(res,409,"Delivery outcome is unknown. Check the mailbox before retrying.");
    }
    const updated = await client.query("UPDATE tottyn_mail.bulk_recipients SET status='queued',message=NULL,next_attempt_at=now() WHERE id=$1 AND status='review'",[req.params.id]);
    rowCount = updated.rowCount ?? 0;
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  if (!(rowCount ?? 0)) return fail(res,409,"This email is no longer available to retry.");
  await postgres.query(`UPDATE tottyn_mail.bulk_runs SET status='running',finished_at=NULL,updated_at=now() WHERE id=(SELECT run_id FROM tottyn_mail.bulk_recipients WHERE id=$1) AND status='completed'`,[req.params.id]);
  return res.sendStatus(202);
});
bulkMailRouter.delete("/review/:id", async(req,res)=>{
  const {rowCount}=await postgres.query(`WITH target AS (SELECT lead_serial_number FROM tottyn_mail.bulk_recipients WHERE id=$1 AND status='review')
    DELETE FROM tottyn_scraper.leads l USING target WHERE l.serial_number=target.lead_serial_number`,[req.params.id]);
  if (!rowCount) return fail(res,409,"This lead is no longer available.");
  await postgres.query(`UPDATE tottyn_mail.bulk_recipients SET status='cancelled' WHERE lead_serial_number=(SELECT lead_serial_number FROM tottyn_mail.bulk_recipients WHERE id=$1) AND status IN ('queued','review')`,[req.params.id]);
  res.sendStatus(204);
});
