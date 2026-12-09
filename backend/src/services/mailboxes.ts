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
  constructor(message: string, disposition: "transient" | "permanent" | "unknown", smtpCode?: number) {
    super(message);
    this.disposition = disposition;
    this.smtpCode = smtpCode;
  }
}

const transports = new Map<string, { revision: number; transporter: Transporter; lastUsed: number }>();
const resolvedHosts = new Map<string, { address: string; expiresAt: number }>();
const TRANSPORT_IDLE_MS = 5 * 60_000;

async function resolvePublicHost(host: string) {
  const cached = resolvedHosts.get(host);
  if (cached && cached.expiresAt > Date.now()) return cached.address;
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const addresses = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
  const address = addresses.flatMap(result => result.status === "fulfilled" ? result.value : [])
    .find(value => ipaddr.process(value).range() === "unicast");
  if (!address) throw new MailboxSendError("SMTP host must resolve to a public mail server.", "permanent");
  resolvedHosts.set(host, { address, expiresAt: Date.now() + 60_000 });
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
  const address = await resolvePublicHost(account.host);
  const transporter = nodemailer.createTransport({
    pool: true, maxConnections: 1, maxMessages: 100,
    host: address, port: account.port, secure: account.port === 465, requireTLS: true,
    tls: { servername: account.host, minVersion: "TLSv1.2" },
    auth: { user: account.username, pass: decryptMailboxPassword(account.secret) },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  });
  transports.set(account.id, { revision, transporter, lastUsed: Date.now() });
  return transporter;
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
  try {
    const info = await transport.sendMail({
      from: { name: account.sender_name, address: account.email }, to: account.recipient,
      subject: account.subject, html: account.body,
    });
    if (!info.accepted?.length) throw new MailboxSendError("The SMTP server rejected the recipient.", "permanent");
    log("info", "smtp_delivery_accepted", { jobId: account.job_id, mailboxId: account.id, provider: account.provider, durationMs: Date.now() - startedAt });
  } catch (error) {
    const responseCode = error && typeof error === "object" && "responseCode" in error ? Number(error.responseCode) : undefined;
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (error instanceof MailboxSendError) throw error;
    if (code === "EAUTH") throw new MailboxSendError("SMTP authentication failed. Check the mailbox app password.", "permanent", responseCode);
    if (code === "EENVELOPE" || (responseCode && responseCode >= 500)) throw new MailboxSendError("The SMTP server rejected the sender or recipient.", "permanent", responseCode);
    if (responseCode && responseCode >= 400) throw new MailboxSendError("The SMTP server temporarily deferred this email.", "transient", responseCode);
    // A socket error after DATA may mean the server accepted the message. Never retry blindly.
    throw new MailboxSendError("Delivery outcome is unknown. Check the mailbox before retrying.", "unknown");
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
    });
    if (!info.accepted?.length) throw new MailboxSendError("The SMTP server rejected the test recipient.", "permanent");
  } catch (error) {
    if (error instanceof MailboxSendError) throw error;
    const responseCode = error && typeof error === "object" && "responseCode" in error ? Number(error.responseCode) : undefined;
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code === "EAUTH") throw new MailboxSendError("SMTP authentication failed. Check the username and app password.", "permanent", responseCode);
    if (code === "EENVELOPE" || (responseCode && responseCode >= 500)) throw new MailboxSendError("The SMTP server rejected the sender or recipient.", "permanent", responseCode);
    if (responseCode && responseCode >= 400) throw new MailboxSendError("The SMTP server temporarily deferred this email.", "transient", responseCode);
    throw new MailboxSendError("Delivery outcome is unknown. Check the mailbox before retrying.", "unknown");
  }
}

async function claimTest() {
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT singleton FROM tottyn_mail.settings FOR UPDATE");
    const { rows: [job] } = await client.query<Mailbox & {
      job_id: string; cooldown_min: number; cooldown_max: number;
    }>(`SELECT a.*, t.id::text AS job_id, s.cooldown_min, s.cooldown_max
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
      const { rows: [ledger] } = await client.query(`INSERT INTO tottyn_mail.sends(account_id,recipient,sender_name,subject,body,status,started_at)
        VALUES($1,$2,'Test','Test','Your SMTP server accepted this test message from Tottyn.','sending',now()) RETURNING id`, [job.id, job.email]);
      job.ledger_send_id = String(ledger.id);
      await client.query("UPDATE tottyn_mail.tests SET status='sending',started_at=now(),ledger_send_id=$2 WHERE id=$1", [job.job_id, ledger.id]);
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
      await postgres.query(`UPDATE tottyn_mail.sends SET status='unknown', message='Delivery outcome is unknown after a worker interruption. Check the recipient before retrying.'
        WHERE status='sending' AND started_at < now()-interval '10 minutes'`);
      await postgres.query(`UPDATE tottyn_mail.tests SET status='unknown',
        message='Delivery outcome is unknown after a worker interruption. Check the mailbox before testing again.'
        WHERE status='sending' AND started_at < now()-interval '10 minutes'`);
      await postgres.query(`UPDATE tottyn_mail.tests t SET status='failed', message='Mailbox settings changed. Queue a new test.'
        FROM tottyn_mail.accounts a WHERE t.account_id=a.id AND t.revision<>a.revision AND t.status='queued'`);
      const job = await claimTest();
      if (job) {
        let sendError: unknown;
        try { await sendMailboxTest(job); } catch (error) { sendError = error; }
        const message = sendError instanceof Error ? sendError.message : sendError ? "The mailbox could not be tested." : null;
        const status = !message ? "passed" : sendError instanceof MailboxSendError && sendError.disposition === "unknown" ? "unknown" : "failed";
        const completion = await postgres.connect();
        try {
        await completion.query("BEGIN");
        await completion.query(`SELECT singleton FROM tottyn_mail.settings FOR UPDATE`);
        const cooldown = randomInt(job.cooldown_min, job.cooldown_max+1);
        await completion.query("UPDATE tottyn_mail.tests SET status=$2,message=$3 WHERE id=$1 AND status='sending'", [job.job_id, status, message]);
        await completion.query("UPDATE tottyn_mail.sends SET status=$2,message=$3,sent_at=CASE WHEN $2='sent' THEN now() END WHERE id=$1 AND status='sending'",
          [job.ledger_send_id, status === "passed" ? "sent" : status, message]);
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
