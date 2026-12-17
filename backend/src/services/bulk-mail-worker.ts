import { bulkMailPolicy } from "./bulk-mail-policy.ts";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { postgres } from "./connections.ts";
import { notifyBulkMail, notifyBulkProgress } from "./bulk-mail-notifications.ts";
import { log } from "../utils/logger.ts";
import { MailboxSendError, mailboxKey, sendMailboxMail, startMailboxHeartbeat, type MailSend } from "./mailboxes.ts";

type Job = MailSend & { recipient_id: string; run_id: string; lead_serial_number: string; campaign_index: number; target: number; attempts: number; ledger_send_id?: string; queue_entered_at: Date; next_attempt_at: Date; bulk_next_send_at: Date };
const MAX_TRANSIENT_ATTEMPTS = 5;
const DEFAULT_INTERVAL_MS = 30000;
const MAX_EXTRA_DELAY_MS = 60000;
let lastQueueDiagnosticAt = 0;
let lastWorkerErrorAt = 0;

function bulkIntervalMs(job: Job) {
  const mailbox = job.id.replace(/-/g, "_").toUpperCase();
  const provider = job.provider?.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const candidates = [
    process.env[`BMAILER_INTERVAL_MAILBOX_${mailbox}_MS`],
    provider && process.env[`BMAILER_INTERVAL_${provider}_MS`],
    process.env.BMAILER_INTERVAL_DEFAULT_MS,
  ];
  const minimum = candidates.map(Number).find(ms => Number.isInteger(ms) && ms >= 1000 && ms <= 900000) ?? DEFAULT_INTERVAL_MS;
  // Draw a new delay per attempt, preserving the configured mailbox minimum.
  return minimum + Math.floor(Math.random() * (MAX_EXTRA_DELAY_MS + 1));
}

function transientSmtpError(error: unknown) {
  if (error instanceof MailboxSendError) return error.disposition === "transient";
  if (!error || typeof error !== "object") return false;
  const code = "responseCode" in error ? Number(error.responseCode) : 0;
  const name = "code" in error ? String(error.code) : "";
  return (code >= 400 && code < 500) || ["ETIMEDOUT","ECONNECTION","ECONNRESET","EPIPE","ESOCKET"].includes(name);
}

const eligibleRecipients = `
      FROM tottyn_mail.bulk_recipients r JOIN tottyn_mail.bulk_runs b ON b.id=r.run_id AND b.status='running'
      JOIN tottyn_mail.accounts a ON a.id=r.account_id
      WHERE r.status='queued' AND r.next_attempt_at<=now() AND a.bulk_next_send_at<=now()
      AND NOT EXISTS (SELECT 1 FROM tottyn_mail.sends s WHERE s.account_id=a.id AND s.status='sending')
      AND NOT EXISTS (SELECT 1 FROM tottyn_mail.tests t WHERE t.account_id=a.id AND t.status='sending')
      AND NOT EXISTS (SELECT 1 FROM tottyn_mail.bulk_recipients active WHERE active.account_id=a.id AND active.status='sending')
      AND ((SELECT count(*) FROM tottyn_mail.sends s WHERE s.account_id=a.id AND s.created_at>=date_trunc('day',now()) AND s.status IN ('sending','sent','unknown')) +
        (SELECT count(*) FROM tottyn_mail.tests t WHERE t.account_id=a.id AND t.queued_at>=date_trunc('day',now()) AND (t.status='queued' OR (t.ledger_send_id IS NULL AND t.status IN ('sending','passed','unknown')))) < (SELECT daily_limit FROM tottyn_mail.settings))
`;

async function claim() {
  const client=await postgres.connect();
  const claimStartedAt=Date.now();
  let settingsLockMs=0, selectionMs=0;
  try {
    await client.query("BEGIN");
    const settingsStartedAt=Date.now();
    await client.query(`SELECT singleton FROM tottyn_mail.settings FOR SHARE`);
    settingsLockMs=Date.now()-settingsStartedAt;
    const selectionStartedAt=Date.now();
    const {rows:[job]}=await client.query<Job>(`SELECT r.id::text AS recipient_id,r.id::text AS job_id,r.run_id::text,r.lead_serial_number,r.campaign_index,r.recipient,r.sender_name,r.subject,r.body,r.attempts,
      r.created_at AS queue_entered_at,r.next_attempt_at,a.bulk_next_send_at,
      a.id,a.email,a.host,a.port,a.username,a.secret,a.provider,a.revision,b.target
      ${eligibleRecipients}
      ORDER BY r.id LIMIT 1 FOR UPDATE OF r,a SKIP LOCKED FOR SHARE OF b SKIP LOCKED`);
    selectionMs=Date.now()-selectionStartedAt;
    if (!job) { await client.query("COMMIT"); return null; }
    // A competing claim can commit after the selection snapshot but before we acquire the mailbox lock.
    const eligible = await client.query(`SELECT 1 ${eligibleRecipients} AND r.id=$1`, [job.recipient_id]);
    if (!eligible.rowCount) { await client.query("COMMIT"); return null; }
    const lease=randomUUID();
    await client.query("UPDATE tottyn_mail.bulk_recipients SET status='sending',started_at=now(),last_attempt_at=now(),heartbeat_at=now(),attempts=attempts+1,lease=$2 WHERE id=$1",[job.recipient_id,lease]);
    const {rows:[ledger]}=await client.query(`INSERT INTO tottyn_mail.sends(account_id,recipient,sender_name,subject,body,status,started_at,
      bulk_run_id,bulk_recipient_id,campaign_index,queue_entered_at,claimed_at,smtp_started_at,retry_count)
      VALUES($1,$2,$3,$4,$5,'sending',now(),$6,$7,$8,$9,now(),now(),$10) RETURNING id`,
      [job.id,job.recipient,job.sender_name,job.subject,job.body,job.run_id,job.recipient_id,job.campaign_index,job.queue_entered_at,job.attempts]);
    job.ledger_send_id=String(ledger.id);
    await client.query("UPDATE tottyn_mail.bulk_recipients SET ledger_send_id=$2 WHERE id=$1",[job.recipient_id,ledger.id]);
    await client.query("UPDATE tottyn_mail.accounts SET last_selected_at=now() WHERE id=$1",[job.id]);
    await client.query("COMMIT");
    log("info","bmailer_job_claimed",{jobId:job.recipient_id,runId:job.run_id,mailboxId:job.id,attempt:job.attempts+1,
      queueWaitMs:Math.max(0,Date.now()-new Date(job.queue_entered_at).getTime()),
      scheduledWaitMs:Math.max(0,Math.max(new Date(job.next_attempt_at).getTime(),new Date(job.bulk_next_send_at).getTime())-new Date(job.queue_entered_at).getTime()),
      queueEnteredAt:new Date(job.queue_entered_at).toISOString(),nextAttemptAt:new Date(job.next_attempt_at).toISOString(),
      mailboxNextSendAt:new Date(job.bulk_next_send_at).toISOString(),
      settingsLockMs,selectionMs,claimMs:Date.now()-claimStartedAt});
    return {job,lease};
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function finish(job: Job, lease: string, error: unknown, acceptedAt: Date | null) {
  const message = acceptedAt ? null : error instanceof MailboxSendError ? error.message : "The SMTP server could not send this email.";
  const retryable = transientSmtpError(error);
  const unknown = error instanceof MailboxSendError && error.disposition === "unknown";
  const pauseCampaign = error instanceof MailboxSendError && error.pauseCampaign;
  const finishStartedAt=Date.now();
  const client=await postgres.connect();
  try {
    await client.query("BEGIN");
    const shouldRetry=Boolean(message)&&retryable&&job.attempts<MAX_TRANSIENT_ATTEMPTS-1;
    // The claim stores attempts before incrementing it. Pace every outcome, including review.
    const delayMs = Math.max(bulkIntervalMs(job), retryable ? Math.min(300000, 30000 * 2 ** job.attempts) : 0);
    const retryDelay = Math.ceil(delayMs / 1000);
    const {rows:[result]}=await client.query(`UPDATE tottyn_mail.bulk_recipients SET status=$3,message=$4,sent_at=CASE WHEN $3='sent' THEN $6::timestamptz END,
      smtp_accepted_at=CASE WHEN $3='sent' THEN $6::timestamptz ELSE smtp_accepted_at END,
      next_attempt_at=CASE WHEN $3='queued' THEN now()+$5::int*interval '1 second' ELSE next_attempt_at END,
      last_retry_delay_seconds=CASE WHEN $3='queued' THEN $5 ELSE last_retry_delay_seconds END,lease=NULL,heartbeat_at=now()
      WHERE id=$1 AND lease=$2 AND status='sending' RETURNING run_id`,[job.recipient_id,lease,shouldRetry?"queued":message?"review":"sent",message,shouldRetry?retryDelay:0,acceptedAt]);
    await client.query(`UPDATE tottyn_mail.accounts
      SET bulk_next_send_at=GREATEST(bulk_next_send_at,clock_timestamp()+$2::int * interval '1 millisecond')
      WHERE id=$1`, [job.id, delayMs]);
    if (!result) {
      // The run may have been reset while this SMTP request was already in flight.
      // Keep the actual delivery ledger accurate without recreating deleted run or lead data.
      await client.query(`UPDATE tottyn_mail.sends SET status=$2,message=$3,outcome=$2,retry_count=$5,
        sent_at=CASE WHEN $2='sent' THEN $4::timestamptz END,
        smtp_accepted_at=CASE WHEN $2='sent' THEN $4::timestamptz END,finalized_at=clock_timestamp()
        WHERE id=$1`,[job.ledger_send_id,message ? (unknown ? "unknown" : "failed") : "sent",message,acceptedAt,job.attempts+1]);
      await client.query("COMMIT");
      return;
    }
    await client.query(`UPDATE tottyn_mail.sends SET status=$2,message=$3,outcome=$2,retry_count=$5,sent_at=CASE WHEN $2='sent' THEN $4::timestamptz END,
      smtp_accepted_at=CASE WHEN $2='sent' THEN $4::timestamptz END,finalized_at=clock_timestamp()
      WHERE id=$1`,[job.ledger_send_id,message?(unknown?"unknown":"failed"):"sent",message,acceptedAt,job.attempts+1]);
    if (message && !shouldRetry) {
      await client.query("UPDATE tottyn_mail.bulk_runs SET failed_count=failed_count+1,updated_at=now() WHERE id=$1",[job.run_id]);
      if (pauseCampaign) {
        const paused = await client.query(`UPDATE tottyn_mail.bulk_runs SET status='paused',updated_at=now()
          WHERE id=$1 AND status='running' AND EXISTS (
            SELECT 1 FROM tottyn_mail.bulk_recipients WHERE run_id=$1 AND status='queued'
          )`, [job.run_id]);
        if (paused.rowCount) {
          await notifyBulkMail(client, job.run_id, `smtp-pause-${job.ledger_send_id}`,
            "Campaign paused after SMTP rejection. Check records requiring review.", "warning", []);
        }
      }
    } else if (!message) {
      await client.query("SELECT serial_number FROM tottyn_scraper.leads WHERE serial_number=$1 FOR UPDATE",[job.lead_serial_number]);
      await client.query(`WITH remaining AS (
        SELECT COALESCE(jsonb_agg(e.email ORDER BY e.position), '[]'::jsonb) AS emails
        FROM tottyn_scraper.leads l CROSS JOIN LATERAL jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(l.details->'correspondentEmails')='array' THEN l.details->'correspondentEmails'
            ELSE jsonb_build_array(l.details->>'correspondentEmail') END
        ) WITH ORDINALITY AS e(email, position)
        WHERE l.serial_number=$1 AND btrim(e.email)<>'' AND lower(btrim(e.email))<>lower($2)
      )
      UPDATE tottyn_scraper.leads l
      SET details=(l.details-'correspondentEmail') || jsonb_build_object('correspondentEmails', remaining.emails)
        || CASE WHEN remaining.emails->0 IS NULL THEN '{}'::jsonb
                ELSE jsonb_build_object('correspondentEmail', remaining.emails->0) END
      FROM remaining WHERE l.serial_number=$1`,[job.lead_serial_number,job.recipient]);
      await client.query(`DELETE FROM tottyn_scraper.leads WHERE serial_number=$1 AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(details->'correspondentEmails')='array' THEN details->'correspondentEmails'
          WHEN NULLIF(details->>'correspondentEmail','') IS NOT NULL THEN jsonb_build_array(details->>'correspondentEmail') ELSE '[]'::jsonb END) e
        WHERE btrim(e)<>'' )`,[job.lead_serial_number]);
      await client.query("UPDATE tottyn_mail.bulk_runs SET sent_count=sent_count+1,updated_at=now() WHERE id=$1",[job.run_id]);
    }
    if (!shouldRetry) await notifyBulkProgress(client, job.run_id);
    await client.query("COMMIT");
    log("info","bmailer_job_finalized",{jobId:job.recipient_id,runId:job.run_id,mailboxId:job.id,
      outcome:message?(unknown?"unknown":shouldRetry?"retry_scheduled":"review"):"sent",
      retryDelaySeconds:shouldRetry?retryDelay:undefined,queueAgeMs:Math.max(0,Date.now()-new Date(job.queue_entered_at).getTime()),
      finalizeMs:Date.now()-finishStartedAt});
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function logQueueWaitReasons() {
  const { rows: [state] } = await postgres.query(`SELECT
    count(*) FILTER (WHERE r.status='queued')::int AS queued,
    count(*) FILTER (WHERE r.status='queued' AND b.status='running' AND r.next_attempt_at>now())::int AS retry_wait,
    count(*) FILTER (WHERE r.status='queued' AND b.status='running' AND a.bulk_next_send_at>now())::int AS provider_wait,
    count(*) FILTER (WHERE r.status='queued' AND b.status='paused')::int AS paused,
    count(*) FILTER (WHERE r.status='queued' AND b.status='running'
      AND (SELECT count(*) FROM tottyn_mail.sends s WHERE s.account_id=a.id AND s.created_at>=date_trunc('day',now()) AND s.status IN ('sending','sent','unknown'))
       +(SELECT count(*) FROM tottyn_mail.tests t WHERE t.account_id=a.id AND t.queued_at>=date_trunc('day',now())
         AND (t.status='queued' OR (t.ledger_send_id IS NULL AND t.status IN ('sending','passed','unknown')))) >= (SELECT daily_limit FROM tottyn_mail.settings))::int AS quota_wait,
    count(*) FILTER (WHERE r.status='queued' AND b.status='running' AND (
      EXISTS(SELECT 1 FROM tottyn_mail.sends s WHERE s.account_id=a.id AND s.status='sending') OR
      EXISTS(SELECT 1 FROM tottyn_mail.tests t WHERE t.account_id=a.id AND t.status='sending') OR
      EXISTS(SELECT 1 FROM tottyn_mail.bulk_recipients x WHERE x.account_id=a.id AND x.status='sending')))::int AS mailbox_busy,
    min(GREATEST(r.next_attempt_at,a.bulk_next_send_at)) FILTER (WHERE r.status='queued' AND b.status='running') AS next_eligible_at,
    min(r.next_attempt_at) FILTER (WHERE r.status='queued' AND b.status='running') AS earliest_retry_at,
    min(a.bulk_next_send_at) FILTER (WHERE r.status='queued' AND b.status='running') AS earliest_mailbox_at,
    max(extract(epoch FROM now()-r.created_at)) FILTER (WHERE r.status='queued') AS oldest_queue_age_seconds
    FROM tottyn_mail.bulk_recipients r JOIN tottyn_mail.bulk_runs b ON b.id=r.run_id
    JOIN tottyn_mail.accounts a ON a.id=r.account_id`);
  if (state.queued) log("info","bmailer_queue_wait",state);
}

async function recoverInterruptedSends() {
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ run_id: string; count: number }>(`WITH interrupted AS (
      UPDATE tottyn_mail.bulk_recipients
      SET status='review',message='Delivery outcome is unknown after a worker interruption. Verify before retrying.',lease=NULL
      WHERE status='sending' AND heartbeat_at<now()-interval '10 minutes' RETURNING run_id,ledger_send_id
    ), ledger AS (
      UPDATE tottyn_mail.sends s
      SET status='unknown',outcome='unknown',message='Delivery outcome is unknown after a worker interruption.',finalized_at=clock_timestamp()
      FROM interrupted i WHERE s.id=i.ledger_send_id
    )
    SELECT run_id,count(*)::int AS count FROM interrupted GROUP BY run_id ORDER BY run_id`);
    for (const { run_id, count } of rows) {
      await client.query("UPDATE tottyn_mail.bulk_runs SET failed_count=failed_count+$2,updated_at=now() WHERE id=$1", [run_id, count]);
      await notifyBulkProgress(client, run_id);
    }
    await client.query("COMMIT");
    return rows.reduce((total, run) => total + run.count, 0);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function runBulkMailQueue(signal: AbortSignal) {
  if (bulkMailPolicy.deliveryHold) {
    log("info", "bulk_mail_worker_disabled", { reason: "no_approved_service" });
    return;
  }
  if (!mailboxKey()) { log("info","bulk_mail_worker_disabled",{reason:"mailbox_key_unavailable"}); return; }
  log("info","bulk_mail_worker_started",{workers:4,fallbackIntervalMs:DEFAULT_INTERVAL_MS,maxExtraDelayMs:MAX_EXTRA_DELAY_MS});
  const worker = async () => { while(!signal.aborted) {
    try {
      const recovered = await recoverInterruptedSends();
      if (recovered) log("error","bmailer_stale_jobs_recovered",{count:recovered,staleAfterSeconds:600});
      const claimed=await claim();
      if (claimed) {
        const {job,lease}=claimed;
        let sendError: unknown;
        const heartbeat = startMailboxHeartbeat(job.ledger_send_id!, { bulkRecipientId: job.recipient_id, lease });
        const smtpStartedAt=Date.now();
        try { await sendMailboxMail(job); } catch(error) { sendError=error; } finally { heartbeat(); }
        const acceptedAt=sendError?null:new Date();
        log("info","bmailer_smtp_finished",{jobId:job.recipient_id,runId:job.run_id,mailboxId:job.id,
          outcome:sendError?(sendError instanceof MailboxSendError?sendError.disposition:"failed"):"accepted",smtpDurationMs:Date.now()-smtpStartedAt});
        await finish(job, lease, sendError, acceptedAt);
        continue;
      }
    } catch(error) {
      if (Date.now()-lastWorkerErrorAt>30000) {
        log("error","bulk_mail_worker_failed",{code:error instanceof Error&&"code" in error?error.code:undefined});
        lastWorkerErrorAt=Date.now();
      }
    }
    if (Date.now()-lastQueueDiagnosticAt>30000) {
      try { await logQueueWaitReasons(); } catch { /* Queue polling will retry on the next interval. */ }
      lastQueueDiagnosticAt=Date.now();
    }
    await setTimeout(1000,undefined,{signal}).catch(()=>{});
  }};
  await Promise.all(Array.from({length:4},()=>worker()));
}
