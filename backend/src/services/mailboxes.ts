import { createCipheriv, createDecipheriv, randomBytes, randomInt } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { setTimeout } from "node:timers/promises";
import ipaddr from "ipaddr.js";
import nodemailer from "nodemailer";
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
  id: string; email: string; host: string; port: number; username: string; secret: string;
};

export type MailSend = Mailbox & { job_id: string; recipient: string; sender_name: string; subject: string; body: string };

export async function sendMailboxMail(account: MailSend) {
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const addresses = await Promise.allSettled([resolver.resolve4(account.host), resolver.resolve6(account.host)]);
  const address = addresses.flatMap(result => result.status === "fulfilled" ? result.value : [])
    .find(value => ipaddr.process(value).range() === "unicast");
  if (!address) throw new Error("SMTP host must resolve to a public mail server.");
  const transport = nodemailer.createTransport({
    host: address, port: account.port, secure: account.port === 465, requireTLS: true,
    tls: { servername: account.host, minVersion: "TLSv1.2" },
    auth: { user: account.username, pass: decryptMailboxPassword(account.secret) },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  });
  try {
    const info = await transport.sendMail({
      from: { name: account.sender_name, address: account.email }, to: account.recipient,
      subject: account.subject, html: account.body,
    });
    if (!info.accepted.length) throw new Error("The SMTP server rejected the recipient.");
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code === "EAUTH") throw new Error("SMTP authentication failed. Check the mailbox app password.");
    if (code === "EENVELOPE") throw new Error("The SMTP server rejected the sender or recipient.");
    if (error instanceof Error && error.message.startsWith("SMTP host")) throw error;
    throw new Error("The SMTP server could not accept this email. Check mailbox settings and try again.");
  } finally {
    transport.close();
  }
}

async function sendMailboxTest(account: Mailbox) {
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const addresses = await Promise.allSettled([resolver.resolve4(account.host), resolver.resolve6(account.host)]);
  const address = addresses.flatMap(result => result.status === "fulfilled" ? result.value : [])
    .find(value => ipaddr.process(value).range() === "unicast");
  if (!address) return "SMTP host must resolve to a public mail server.";
  const transport = nodemailer.createTransport({
    host: address, port: account.port, secure: account.port === 465, requireTLS: true,
    tls: { servername: account.host, minVersion: "TLSv1.2" },
    auth: { user: account.username, pass: decryptMailboxPassword(account.secret) },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  try {
    const info = await transport.sendMail({
      from: { name: "Test", address: account.email }, to: account.email,
      subject: "Test",
      text: "Your SMTP server accepted this test message from Tottyn.",
    });
    return info.accepted.length ? null : "The SMTP server rejected the test recipient.";
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    return code === "EAUTH" ? "SMTP authentication failed. Check the username and app password."
      : code === "EENVELOPE" ? "The SMTP server rejected the sender or recipient."
      : "The SMTP server could not accept the test. Check the host, port, and TLS settings.";
  } finally {
    transport.close();
  }
}

async function claimTest() {
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    const { rows: [settings] } = await client.query<{ next_send_at: Date }>("SELECT next_send_at FROM tottyn_mail.settings FOR UPDATE");
    const { rows: [busy] } = await client.query<{ busy: boolean }>(`SELECT EXISTS(SELECT 1 FROM tottyn_mail.sends WHERE status='sending') OR EXISTS(SELECT 1 FROM tottyn_mail.bulk_recipients WHERE status='sending') AS busy`);
    if (busy.busy || settings.next_send_at.getTime() > Date.now()) { await client.query("COMMIT"); return null; }
    const { rows: [job] } = await client.query<Mailbox & {
      job_id: string; cooldown_min: number; cooldown_max: number;
    }>(`SELECT a.*, t.id::text AS job_id, s.cooldown_min, s.cooldown_max
      FROM tottyn_mail.tests t
      JOIN tottyn_mail.accounts a ON a.id=t.account_id AND a.revision=t.revision
      CROSS JOIN tottyn_mail.settings s
      WHERE t.status='queued' AND a.next_send_at<=now()
        AND (SELECT count(*) FROM tottyn_mail.sends recent WHERE recent.account_id=a.id
          AND recent.created_at>=date_trunc('day',now()) AND recent.status IN ('sending','sent','unknown')) +
        (SELECT count(*) FROM tottyn_mail.tests recent WHERE recent.account_id=a.id
          AND recent.queued_at>=date_trunc('day',now()) AND recent.status IN ('queued','sending','passed')) +
        (SELECT count(*) FROM tottyn_mail.bulk_recipients r WHERE r.account_id=a.id AND r.status='queued') < s.daily_limit
      ORDER BY t.id LIMIT 1 FOR UPDATE OF a,t SKIP LOCKED`);
    if (job) {
      await client.query("UPDATE tottyn_mail.tests SET status='sending', started_at=now() WHERE id=$1", [job.job_id]);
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
      await postgres.query(`UPDATE tottyn_mail.tests SET status='failed',
        message='Delivery was interrupted. Check the mailbox before testing again.'
        WHERE status='sending' AND started_at < now()-interval '10 minutes'`);
      await postgres.query(`UPDATE tottyn_mail.tests t SET status='failed', message='Mailbox settings changed. Queue a new test.'
        FROM tottyn_mail.accounts a WHERE t.account_id=a.id AND t.revision<>a.revision AND t.status='queued'`);
      const job = await claimTest();
      if (job) {
        const message = await sendMailboxTest(job).catch(() => "The mailbox could not be tested. Check the backend configuration.");
        const completion = await postgres.connect();
        try {
        await completion.query("BEGIN");
        await completion.query(`SELECT singleton FROM tottyn_mail.settings FOR UPDATE`);
        const cooldown = randomInt(job.cooldown_min, job.cooldown_max+1);
        await completion.query(`WITH locked AS MATERIALIZED (
          SELECT id FROM tottyn_mail.accounts WHERE id=$5 FOR UPDATE
        ), finished AS (
          UPDATE tottyn_mail.tests t SET status=$2, message=$3
          FROM locked WHERE t.id=$1 AND t.status='sending' AND t.account_id=locked.id
          RETURNING t.account_id
        ) UPDATE tottyn_mail.accounts a SET next_send_at=CASE WHEN $2='passed' THEN now()+$4::integer*interval '1 second' ELSE a.next_send_at END
          FROM finished WHERE a.id=finished.account_id`,
          [job.job_id, message ? "failed" : "passed", message, cooldown, job.id]);
        if (!message) await completion.query(`UPDATE tottyn_mail.settings SET next_send_at=now()+$1::integer*interval '1 second',cooldown_seconds=$1`,[cooldown]);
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
