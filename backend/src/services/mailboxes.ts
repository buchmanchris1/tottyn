import { createCipheriv, createDecipheriv, randomBytes, randomInt } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { setTimeout } from "node:timers/promises";
import ipaddr from "ipaddr.js";
import nodemailer, { type Transporter } from "nodemailer";
import { postgres } from "./connections.ts";
import { log } from "../utils/logger.ts";

export function mailboxKey() {
  const value = process.env.SMTP_ENCRYPTION_KEY ?? "";
  return /^[\da-f]{64}$/i.test(value) ? Buffer.from(value, "hex") : null;
}

export function encryptMailboxPassword(password: string) {
  const key = mailboxKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

function decryptMailboxPassword(secret: string) {
  const key = mailboxKey();
  if (!key) throw new Error("Mailbox encryption key is unavailable.");
  const bytes = Buffer.from(secret, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

type Mailbox = {
  id: string; email: string; host: string; port: number; username: string; secret: string; provider?: string; revision?: number; ledger_send_id?: string;
};

export type MailSend = Mailbox & { job_id: string; recipient: string; sender_name: string; subject: string; body: string };

export class MailboxSendError extends Error {
  readonly disposition: "transient" | "permanent" | "unknown";
  readonly smtpCode?: number;
  readonly pauseCampaign: boolean;
  constructor(message: string, disposition: "transient" | "permanent" | "unknown", smtpCode?: number, pauseCampaign = false) {
    super(message);
    this.pauseCampaign = pauseCampaign;
    this.disposition = disposition;
    this.smtpCode = smtpCode;
  }
}

function classifySmtpFailure(error: unknown, test = false): MailboxSendError {
  if (error instanceof MailboxSendError) return error;
  const details = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const { code, command } = details;
  const status = Number(details.responseCode);
  // Only expose numeric status codes. Provider replies can contain private data.
  const enhanced = typeof details.response === "string"
    ? details.response.match(/^\d{3}[ -]([45]\.\d{1,3}\.\d{1,3})\b/)?.[1] : undefined;
  const hasStatus = Number.isInteger(status) && status >= 400 && status < 600;
  const prefix = hasStatus ? `SMTP ${status}${enhanced ? " " + enhanced : ""}` : "SMTP";
  if (code === "EABORT") {
    return new MailboxSendError(`SMTP ${test ? "test" : "send"} exceeded the 90-second deadline. Delivery outcome is unknown. Verify before retrying.`, "unknown");
  }
  if (hasStatus && status < 500) {
    const stage = command === "MAIL FROM" ? "sender verification" : command === "RCPT TO" ? "recipient verification"
      : command === "DATA" ? "message submission" : code === "EAUTH" ? "authentication" : "delivery";
    return new MailboxSendError(`${prefix} temporarily deferred ${stage}.`, "transient", status);
  }
  if (code === "EAUTH") {
    return new MailboxSendError(`${prefix} authentication failed.`, "permanent", hasStatus ? status : undefined, true);
  }
  if (hasStatus || code === "EENVELOPE") {
    const reply = typeof details.response === "string" ? details.response : "";
    if (/^5\d{2}[ -](?:5\.\d+\.\d+\s+)?unusual sending activity detected/i.test(reply)) {
      return new MailboxSendError(`${prefix} reports unusual sending activity. Check the account’s outbound restrictions.`, "permanent", status, true);
    }
    if (enhanced === "5.4.6" && /\b(?:routing loop|mail loop|too many hops)\b/i.test(reply)) {
      return new MailboxSendError(`${prefix} reports a routing loop. Ask the mail provider to trace the route before retrying.`, "permanent", status, true);
    }
    const reason = command === "MAIL FROM" ? "rejected the sender."
      : command === "RCPT TO" ? "rejected the recipient."
      : command === "DATA" ? "rejected the message. Check the provider’s delivery logs for the reason."
      : command === "API" ? "envelope is invalid. Check the sender and recipient addresses."
      : "rejected the request.";
    const pauseCampaign = command === "MAIL FROM" || command === "DATA" ||
      enhanced === "5.4.6" || enhanced?.startsWith("5.7.") === true;
    return new MailboxSendError(`${prefix} ${reason}`, "permanent", hasStatus ? status : undefined, pauseCampaign);
  }
  // A socket error after DATA may mean the server accepted the message. Never retry blindly.
  return new MailboxSendError("Delivery outcome is unknown. Check the mailbox before retrying.", "unknown");
}

type TransportState = {
  revision: number;
  transporter: Transporter;
  createdAt: number;
  lastUsed: number;
  activeJobId?: string;
  sendStartedAt?: number;
  networkReadyAt?: number;
  ehloStartedAt?: number;
  authStartedAt?: number;
  authenticated: boolean;
  readyAt?: number;
};

const transports = new Map<string, TransportState>();
const resolvedHosts = new Map<string, { address: string; expiresAt: number }>();
const TRANSPORT_IDLE_MS = 5 * 60_000;
const SMTP_SEND_DEADLINE_MS = 90_000;

function createSmtpLogger(accountId: string, state: TransportState) {
  const observe = (level: string, args: unknown[]) => {
    const data = args[0] && typeof args[0] === "object" ? args[0] as Record<string, unknown> : {};
    const message = typeof args[1] === "string" ? args[1] : "";
    const now = Date.now();
    const phase = (name: string, durationMs: number) => {
      if (state.activeJobId) log("info", "smtp_phase_timing", { jobId: state.activeJobId, mailboxId: accountId, phase: name, durationMs });
    };
    if (data.tnx === "network" && message.includes("established to")) {
      state.networkReadyAt = now;
      state.authenticated = false;
      if (state.sendStartedAt) phase("connection_ready", now - state.sendStartedAt);
      return;
    }
    if (data.tnx === "network" && message === "Connection closed") {
      state.authenticated = false;
      return;
    }
    if (level === "debug" && data.tnx === "server" && /^220[ -]/.test(message)) {
      if (state.networkReadyAt) phase("greeting", now - state.networkReadyAt);
      return;
    }
    if (level === "debug" && data.tnx === "client" && /^EHLO\s/i.test(message)) {
      state.ehloStartedAt = now;
      return;
    }
    if (level === "debug" && data.tnx === "server" && /^250\s/.test(message) && state.ehloStartedAt) {
      phase("ehlo", now - state.ehloStartedAt);
      state.ehloStartedAt = undefined;
      return;
    }
    if (level === "debug" && data.tnx === "client" && /^AUTH(?:\s|$)/i.test(message)) {
      state.authStartedAt = now;
      return;
    }
    if (data.tnx === "smtp" && data.action === "authenticated") {
      state.authenticated = true;
      state.readyAt = now;
      if (state.authStartedAt) phase("authentication", now - state.authStartedAt);
    }
  };
  return Object.fromEntries(["trace", "debug", "info", "warn", "error", "fatal"].map((level) => [
    level, (...args: unknown[]) => observe(level, args),
  ]));
}

async function resolvePublicHost(host: string, mailboxId: string) {
  const cached = resolvedHosts.get(host);
  if (cached && cached.expiresAt > Date.now()) return cached.address;
  const startedAt = Date.now();
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const addresses = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
  const address = addresses.flatMap(result => result.status === "fulfilled" ? result.value : [])
    .find(value => ipaddr.process(value).range() === "unicast");
  if (!address) throw new MailboxSendError("SMTP host must resolve to a public mail server.", "permanent");
  resolvedHosts.set(host, { address, expiresAt: Date.now() + 60_000 });
  log("info", "smtp_phase_timing", { mailboxId, phase: "dns_resolution", durationMs: Date.now() - startedAt });
  return address;
}

async function transportFor(account: Mailbox) {
  const existing = transports.get(account.id);
  const revision = account.revision ?? 0;
  if (existing && existing.revision === revision) {
    existing.lastUsed = Date.now();
    return existing.transporter;
  }
  existing?.transporter.close();
  const address = await resolvePublicHost(account.host, account.id);
  const state: TransportState = { revision, transporter: undefined as unknown as Transporter, createdAt: Date.now(), lastUsed: Date.now(), authenticated: false };
  const transporter = nodemailer.createTransport({
    pool: true, maxConnections: 1, maxMessages: 100,
    transactionLog: true, logger: createSmtpLogger(account.id, state),
    host: address, port: account.port, secure: account.port === 465, requireTLS: true,
    tls: { servername: account.host, minVersion: "TLSv1.2" },
    auth: { user: account.username, pass: decryptMailboxPassword(account.secret) },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  });
  state.transporter = transporter;
  transports.set(account.id, state);
  return transporter;
}

export async function verifyMailboxConnection(account: Mailbox) {
  const transport = await transportFor(account);
  return transport.verify();
}

export function invalidateMailboxTransport(id: string) {
  transports.get(id)?.transporter.close();
  transports.delete(id);
}

export function closeMailboxTransports() {
  for (const { transporter } of transports.values()) transporter.close();
  transports.clear();
  resolvedHosts.clear();
}

export function startMailboxHeartbeat(sendId: string, options: { bulkRecipientId?: string; lease?: string; testId?: string } = {}) {
  let active = false;
  const timer = setInterval(() => {
    if (active) return;
    active = true;
    void (async () => {
      try {
        await postgres.query("UPDATE tottyn_mail.sends SET heartbeat_at=now() WHERE id=$1 AND status='sending'", [sendId]);
        if (options.bulkRecipientId && options.lease) {
          await postgres.query("UPDATE tottyn_mail.bulk_recipients SET heartbeat_at=now() WHERE id=$1 AND lease=$2 AND status='sending'", [options.bulkRecipientId, options.lease]);
        }
        if (options.testId) await postgres.query("UPDATE tottyn_mail.tests SET heartbeat_at=now() WHERE id=$1 AND status='sending'", [options.testId]);
      } catch (error) {
        log("error", "mail_delivery_heartbeat_failed", { code: error instanceof Error && "code" in error ? error.code : undefined });
      } finally { active = false; }
    })();
  }, 30_000);
  timer.unref();
  return () => clearInterval(timer);
}

setInterval(() => {
  const now = Date.now();
  for (const [id, item] of transports) if (now - item.lastUsed > TRANSPORT_IDLE_MS) invalidateMailboxTransport(id);
}, 60_000).unref();

export async function sendMailboxMail(account: MailSend) {
  const startedAt = Date.now();
  let transport: Transporter;
  try { transport = await transportFor(account); }
  catch (error) {
    if (error instanceof MailboxSendError) throw error;
    throw new MailboxSendError("Could not establish a secure SMTP connection.", "transient");
  }
  const state = transports.get(account.id);
  const connectionReused = state?.authenticated ?? false;
  if (state) {
    state.activeJobId = account.job_id;
    state.sendStartedAt = Date.now();
    if (state.readyAt) log("info", "smtp_phase_timing", { jobId: account.job_id, mailboxId: account.id,
      phase: "connection_setup_before_job", durationMs: state.readyAt-state.createdAt, connectionReused: true });
  }
  try {
    const info = await transport.sendMail({
      from: { name: account.sender_name, address: account.email }, to: account.recipient,
      subject: account.subject, html: account.body, signal: AbortSignal.timeout(SMTP_SEND_DEADLINE_MS),
    });
    if (!info.accepted?.length) throw new MailboxSendError("The SMTP server rejected the recipient.", "permanent");
    log("info", "smtp_delivery_accepted", { jobId: account.job_id, mailboxId: account.id, provider: account.provider, connectionReused, durationMs: Date.now() - startedAt });
  } catch (error) {
    const responseCode = error && typeof error === "object" && "responseCode" in error ? Number(error.responseCode) : undefined;
    const code = error instanceof Error && "code" in error ? error.code : null;
    log("error", "smtp_delivery_failed", { jobId: account.job_id, mailboxId: account.id, provider: account.provider, code, responseCode, durationMs: Date.now()-startedAt });
    throw classifySmtpFailure(error);
  } finally {
    if (state) {
      state.activeJobId = undefined;
      state.sendStartedAt = undefined;
    }
  }
}

async function sendMailboxTest(account: Mailbox) {
  let transport: Transporter;
  try { transport = await transportFor(account); }
  catch (error) { throw error instanceof MailboxSendError ? error : new MailboxSendError("Could not establish SMTP connection.", "transient"); }
  try {
    const info = await transport.sendMail({
      from: { name: "Test", address: account.email }, to: account.email,
      subject: "Test",
      text: "Your SMTP server accepted this test message from Tottyn.",
      signal: AbortSignal.timeout(SMTP_SEND_DEADLINE_MS),
    });
    if (!info.accepted?.length) throw new MailboxSendError("The SMTP server rejected the test recipient.", "permanent");
  } catch (error) {
    throw classifySmtpFailure(error, true);
  }
}

async function claimTest() {
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT singleton FROM tottyn_mail.settings FOR SHARE");
    const { rows: [job] } = await client.query<Mailbox & {
      job_id: string; cooldown_min: number; cooldown_max: number; queued_at: Date;
    }>(`SELECT a.*,t.id::text AS job_id,t.queued_at,s.cooldown_min,s.cooldown_max
      FROM tottyn_mail.tests t
      JOIN tottyn_mail.accounts a ON a.id=t.account_id AND a.revision=t.revision
      CROSS JOIN tottyn_mail.settings s
      WHERE t.status='queued' AND a.next_send_at<=now()
        AND NOT EXISTS (SELECT 1 FROM tottyn_mail.sends x WHERE x.account_id=a.id AND x.status='sending')
        AND NOT EXISTS (SELECT 1 FROM tottyn_mail.bulk_recipients x WHERE x.account_id=a.id AND x.status='sending')
        AND (SELECT count(*) FROM tottyn_mail.sends recent WHERE recent.account_id=a.id
          AND recent.created_at>=date_trunc('day',now()) AND recent.status IN ('sending','sent','unknown')) +
        (SELECT count(*) FROM tottyn_mail.tests recent WHERE recent.account_id=a.id
          AND recent.queued_at>=date_trunc('day',now()) AND (recent.status='queued' OR (recent.ledger_send_id IS NULL AND recent.status IN ('sending','passed','unknown')))) +
        (SELECT count(*) FROM tottyn_mail.bulk_recipients r WHERE r.account_id=a.id AND r.status='queued') < s.daily_limit
      ORDER BY t.id LIMIT 1 FOR UPDATE OF a,t SKIP LOCKED`);
    if (job) {
      const { rows: [ledger] } = await client.query(`INSERT INTO tottyn_mail.sends(account_id,recipient,sender_name,subject,body,status,started_at,claimed_at,queue_entered_at,smtp_started_at)
        VALUES($1,$2,'Test','Test','Your SMTP server accepted this test message from Tottyn.','sending',now(),now(),$3,now()) RETURNING id`, [job.id, job.email, job.queued_at]);
      job.ledger_send_id = String(ledger.id);
      await client.query("UPDATE tottyn_mail.tests SET status='sending',started_at=now(),heartbeat_at=now(),ledger_send_id=$2 WHERE id=$1", [job.job_id, ledger.id]);
    }
    await client.query("COMMIT");
    return job;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function runMailboxQueue(signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      const staleSends = await postgres.query(`UPDATE tottyn_mail.sends SET status='unknown',message='Delivery outcome is unknown after a worker interruption. Check the recipient before retrying.',finalized_at=clock_timestamp()
        WHERE status='sending' AND heartbeat_at < now()-interval '10 minutes' RETURNING id`);
      if (staleSends.rowCount) log("error","mail_delivery_stale_recovered",{count:staleSends.rowCount,staleAfterSeconds:600});
      await postgres.query(`UPDATE tottyn_mail.tests SET status='unknown',
        message='Delivery outcome is unknown after a worker interruption. Check the mailbox before testing again.'
        WHERE status='sending' AND heartbeat_at < now()-interval '10 minutes'`);
      await postgres.query(`UPDATE tottyn_mail.tests t SET status='failed', message='Mailbox settings changed. Queue a new test.'
        FROM tottyn_mail.accounts a WHERE t.account_id=a.id AND t.revision<>a.revision AND t.status='queued'`);
      const job = await claimTest();
      if (job) {
        const stopHeartbeat = startMailboxHeartbeat(job.ledger_send_id!, { testId: job.job_id });
        const smtpStartedAt = Date.now();
        let sendError: unknown;
        try { await sendMailboxTest(job); } catch (error) { sendError = error; } finally { stopHeartbeat(); }
        const acceptedAt = sendError ? null : new Date();
        log("info","mailbox_test_smtp_finished",{jobId:job.job_id,mailboxId:job.id,outcome:sendError?"failed":"accepted",smtpDurationMs:Date.now()-smtpStartedAt,
          queueWaitMs:Math.max(0,smtpStartedAt-new Date(job.queued_at).getTime())});
        const message = sendError instanceof Error ? sendError.message : sendError ? "The mailbox could not be tested." : null;
        const status = !message ? "passed" : sendError instanceof MailboxSendError && sendError.disposition === "unknown" ? "unknown" : "failed";
        const completion = await postgres.connect();
        try {
        await completion.query("BEGIN");
        await completion.query(`SELECT singleton FROM tottyn_mail.settings FOR UPDATE`);
        const cooldown = randomInt(job.cooldown_min, job.cooldown_max+1);
        await completion.query("UPDATE tottyn_mail.tests SET status=$2,message=$3 WHERE id=$1 AND status='sending'", [job.job_id, status, message]);
        await completion.query(`UPDATE tottyn_mail.sends SET status=$2,outcome=$2,message=$3,sent_at=CASE WHEN $2='sent' THEN $4::timestamptz END,
          smtp_accepted_at=CASE WHEN $2='sent' THEN $4::timestamptz END,finalized_at=clock_timestamp() WHERE id=$1 AND status='sending'`,
          [job.ledger_send_id, status === "passed" ? "sent" : status, message, acceptedAt]);
        if (!message) {
          await completion.query("UPDATE tottyn_mail.accounts SET next_send_at=now()+$2::integer*interval '1 second' WHERE id=$1", [job.id, cooldown]);
          await completion.query(`UPDATE tottyn_mail.settings SET next_send_at=now()+$1::integer*interval '1 second',cooldown_seconds=$1`,[cooldown]);
        }
        await completion.query("COMMIT");
        } catch(error) { await completion.query("ROLLBACK"); throw error; }
        finally { completion.release(); }
        continue;
      }
    } catch (error) {
      log("error", "mailbox_queue_failed", { code: error instanceof Error && "code" in error ? error.code : undefined });
    }
    await setTimeout(3000, undefined, { signal }).catch(() => {});
  }
}
