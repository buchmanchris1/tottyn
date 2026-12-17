import { updateSendingSettings } from "./sending-settings.ts";
import { emailPattern, nextMailLead, removeLeadRecipient } from "../services/mail-leads.ts";
import { serverApis } from "./server-apis.ts";
import { randomInt, randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { postgres } from "../services/connections.ts";
import { cleanText } from "../services/identity.ts";
import { renderTemplateEmail } from "../services/template-html.ts";
import { encryptMailboxPassword, invalidateMailboxTransport, MailboxSendError, mailboxKey, sendMailboxMail, startMailboxHeartbeat, type MailSend } from "../services/mailboxes.ts";
import { session } from "./auth.ts";

export const mailboxesRouter = Router();
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const hostname =
  /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z][a-z\d-]{1,62}$/i;
const presets = {
  gmail: { provider: "Gmail", host: "smtp.gmail.com" },
  zoho: { provider: "Zoho", host: "smtp.zoho.com" },
} as const;
const fail = (
  res: Response,
  status: number,
  message: string,
  fields?: string[],
) => res.status(status).json({ error: { message, fields } });

mailboxesRouter.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const active = await session(req);
  if (!active) return fail(res, 401, "Please log in.");
  if (!["Admin", "Developer", "Tester"].includes(active.role))
    return fail(res, 403, "Access is not permitted.");
  res.locals.role = active.role;
  res.locals.actorId = active.id;
  next();
});

mailboxesRouter.use("/server", serverApis);

function requireRole(res: Response, roles: readonly string[]) {
  if (roles.includes(res.locals.role as string)) return true;
  fail(res, 403, "You do not have permission to perform this mailbox action.");
  return false;
}

mailboxesRouter.get("/", async (_req, res) => {
  const [accounts, settings, usage] = await Promise.all([
    postgres.query(`SELECT a.id,a.provider,a.name,a.email,a.host,a.port,a.username,
        t.status,t.message AS "testMessage"
      FROM tottyn_mail.accounts a LEFT JOIN LATERAL (
        SELECT status,message FROM tottyn_mail.tests WHERE account_id=a.id AND revision=a.revision
        ORDER BY id DESC LIMIT 1
      ) t ON true ORDER BY a.name,a.id`),
    postgres.query(`SELECT daily_limit AS "dailyLimit",cooldown_min AS "cooldownMin",cooldown_max AS "cooldownMax",
        next_send_at AS "nextSendAt",cooldown_seconds AS "cooldownSeconds"
      FROM tottyn_mail.settings`),
    postgres.query(`SELECT ((SELECT count(*) FROM tottyn_mail.sends
      WHERE created_at>=date_trunc('day',now()) AND status='sent') +
      (SELECT count(*) FROM tottyn_mail.tests
      WHERE queued_at>=date_trunc('day',now()) AND status='passed' AND ledger_send_id IS NULL))::int AS sent`),
  ]);
  const setting = settings.rows[0];
  const nextSendAtMs = setting.nextSendAt ? Date.parse(setting.nextSendAt) : 0;
  const activeCooldown = Number.isFinite(nextSendAtMs) && nextSendAtMs > Date.now() &&
    nextSendAtMs <= Date.now() + 90000 && setting.cooldownSeconds >= 30 && setting.cooldownSeconds <= 90;
  const cooldownRemaining = activeCooldown ? Math.ceil((nextSendAtMs - Date.now()) / 1000) : 0;
  return res.json({
    accounts: res.locals.role === "Developer" ? accounts.rows : [],
    accountCount: accounts.rows.length,
    settings: {
      dailyLimit: setting.dailyLimit,
      cooldownMin: setting.cooldownMin,
      cooldownMax: setting.cooldownMax,
      cooldownSeconds: activeCooldown ? setting.cooldownSeconds : 0,
    },
    sentToday: usage.rows[0].sent,
    cooldownRemaining,
  });
});

mailboxesRouter.get("/lead", async (_req, res) => {
  if (!requireRole(res, ["Admin", "Tester"])) return;
  return res.json({ lead: await nextMailLead(postgres) });
});

mailboxesRouter.post("/send", async (req, res) => {
  if (!requireRole(res, ["Admin", "Tester"])) return;
  if (!mailboxKey()) return fail(res, 503, "Mailbox encryption is unavailable. Check the backend SMTP encryption configuration.");
  const input = req.body ?? {};
  const recipient = cleanText(input.recipient, 254).toLowerCase();
  const { leadVersion } = input;
  if (leadVersion !== undefined && (typeof leadVersion !== "string" || !/^[a-f0-9]{32}$/.test(leadVersion))) {
    return fail(res, 422, "Refresh the lead and try again.", ["recipient"]);
  }
  if (!emailPattern.test(recipient)) return fail(res, 422, "Enter a valid recipient email address.", ["recipient"]);
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  if (typeof input.template !== "string" || !uuid.test(input.template) ||
      typeof input.subject !== "string" || (input.subject !== "__other__" && !uuid.test(input.subject)) ||
      typeof input.senderName !== "string" || (input.senderName !== "__other__" && !uuid.test(input.senderName))) {
    return fail(res, 422, "Choose a saved template, from name, and subject.");
  }
  const fields = input.fields && typeof input.fields === "object" && !Array.isArray(input.fields) ? input.fields : {};
  const subjectFields = input.subjectFields && typeof input.subjectFields === "object" && !Array.isArray(input.subjectFields) ? input.subjectFields : {};
  const { rows: [template] } = await postgres.query<{content:{body:string;bodyHtml?:string;fields?:{key:string;required:boolean;maxCharacters:string}[]}}>(
    "SELECT content FROM tottyn_mail.profile_options WHERE id=$1 AND kind='templates'", [input.template]);
  if (!template || typeof template.content.body !== "string") return fail(res, 422, "The selected template is unavailable.", ["template"]);
  let senderName = "";
  if (input.senderName === "__other__") senderName = cleanText(input.customName, 160);
  else {
    const { rows: [sender] } = await postgres.query<{name:string}>(
      "SELECT name FROM tottyn_mail.profile_options WHERE id=$1 AND kind='sender-names'", [input.senderName]);
    senderName = sender?.name ?? "";
  }
  if (!senderName) return fail(res, 422, "Choose a valid from name.", ["senderName"]);
  let subjectText = "";
  let subjectDefinitions: {key:string;required:boolean;maxCharacters:string}[] = [];
  if (input.subject === "__other__") subjectText = cleanText(input.customSubject, 78);
  else {
    const { rows: [saved] } = await postgres.query<{content:{subject?:string;fields?:{key:string;required:boolean;maxCharacters:string}[]}}>(
      "SELECT content FROM tottyn_mail.profile_options WHERE id=$1 AND kind='subjects'", [input.subject]);
    subjectText = saved?.content.subject ?? "";
    subjectDefinitions = saved?.content.fields ?? [];
  }
  if (!subjectText || /[\r\n]/.test(subjectText)) return fail(res, 422, "Enter a valid single-line subject.", ["subject"]);
  const render = (source: string, values: Record<string, unknown>, schema: {key:string;required:boolean;maxCharacters:string;type?:string}[], html = false) => {
    for (const definition of schema) {
      const raw = typeof values[definition.key] === "string" ? (values[definition.key] as string).trim() : "";
      const max = Number(definition.maxCharacters) || 4000;
      if (definition.required && !raw) throw new Error("Complete all required template fields.");
      if (raw.length > max) throw new Error("A template field exceeds its character limit.");
      if (definition.type === "Email" && raw && !emailPattern.test(raw)) throw new Error("Enter a valid email in the template fields.");
      if (definition.type === "URL" && raw && !/^https?:\/\//i.test(raw)) throw new Error("Enter a valid HTTP or HTTPS URL in the template fields.");
      if (definition.type === "Number" && raw && !Number.isFinite(Number(raw))) throw new Error("Enter a valid number in the template fields.");
      if (definition.type === "Date" && raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error("Enter a valid date in the template fields.");
      if (!html && /[\r\n]/.test(raw)) throw new Error("Subject fields must use a single line.");
    }
    return source.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_match, key: string) => {
      const definition = schema.find((field) => field.key === key);
      if (!definition) throw new Error("A template field is no longer available.");
      const value = typeof values[key] === "string" ? cleanText(values[key], Number(definition.maxCharacters) || 4000) : "";
      return value;
    });
  };
  let email: ReturnType<typeof renderTemplateEmail>;
  try {
    email = renderTemplateEmail(template.content, (source) => render(source, fields, template.content.fields ?? [], true));
    subjectText = render(subjectText, subjectFields, subjectDefinitions);
  } catch (error) { return fail(res, 422, error instanceof Error ? error.message : "Check the template fields."); }
  if (subjectText.length > 78) return fail(res, 422, "The completed subject exceeds 78 characters.", ["subject"]);
  if (email.plainText.length > 40000) return fail(res, 422, "The completed email exceeds the 40,000 character limit.");
  const body = email.html;

  const client = await postgres.connect();
  let clientReleased = false;
  try {
    await client.query("BEGIN");
    const { rows: [settings] } = await client.query<{daily_limit:number;cooldown_min:number;cooldown_max:number;next_send_at:Date}>(
      "SELECT daily_limit,cooldown_min,cooldown_max,next_send_at FROM tottyn_mail.settings FOR UPDATE");
    if (settings.next_send_at.getTime() > Date.now() && settings.next_send_at.getTime() <= Date.now() + 90000) {
      await client.query("ROLLBACK");
      return fail(res, 429, "Please wait for the sending cooldown to finish.");
    }
    // The settings lock serializes claims with other sends and bulk starts.
    const lead = leadVersion ? await nextMailLead(client) : null;
    if (leadVersion) {
      if (!lead || lead.version !== leadVersion || lead.recipient !== recipient) {
        await client.query("ROLLBACK");
        return fail(res, 409, "The leads pool changed. Review the new recipient before sending.", ["recipient"]);
      }
      const busy = await client.query(
        `SELECT 1 FROM tottyn_mail.sends WHERE status='sending' AND recipient=$1
         UNION ALL SELECT 1 FROM tottyn_mail.bulk_recipients
         WHERE status IN ('queued','sending','review') AND lead_serial_number=$2 AND recipient=$1 LIMIT 1`,
        [recipient, lead.fields.serialNumber],
      );
      if (busy.rowCount) {
        await client.query("ROLLBACK");
        return fail(res, 409, "This recipient is already being processed.");
      }
    }
    const { rows: [account] } = await client.query<Omit<MailSend, "job_id" | "recipient" | "sender_name" | "subject" | "body">>(`SELECT a.id,a.email,a.host,a.port,a.username,a.secret,a.provider,a.revision FROM tottyn_mail.accounts a
      WHERE NOT EXISTS (SELECT 1 FROM tottyn_mail.sends x WHERE x.account_id=a.id AND x.status='sending')
        AND NOT EXISTS (SELECT 1 FROM tottyn_mail.tests x WHERE x.account_id=a.id AND x.status='sending')
        AND NOT EXISTS (SELECT 1 FROM tottyn_mail.bulk_recipients x WHERE x.account_id=a.id AND x.status='sending')
        AND (SELECT count(*) FROM tottyn_mail.sends s
        WHERE s.account_id=a.id AND s.created_at>=date_trunc('day',now())
          AND s.status IN ('sending','sent','unknown')) +
        (SELECT count(*) FROM tottyn_mail.tests t WHERE t.account_id=a.id
          AND t.queued_at>=date_trunc('day',now()) AND (t.status='queued' OR (t.ledger_send_id IS NULL AND t.status IN ('sending','passed','unknown')))) +
        (SELECT count(*) FROM tottyn_mail.bulk_recipients r WHERE r.account_id=a.id AND r.status='queued') < $1
      ORDER BY (SELECT count(*) FROM tottyn_mail.sends s WHERE s.account_id=a.id
        AND s.created_at>=date_trunc('day',now()) AND s.status IN ('sending','sent','unknown')) +
        (SELECT count(*) FROM tottyn_mail.tests t WHERE t.account_id=a.id
          AND t.queued_at>=date_trunc('day',now()) AND (t.status='queued' OR (t.ledger_send_id IS NULL AND t.status IN ('sending','passed','unknown')))) +
        (SELECT count(*) FROM tottyn_mail.bulk_recipients r WHERE r.account_id=a.id AND r.status='queued'),
        a.last_selected_at NULLS FIRST,a.id LIMIT 1 FOR UPDATE OF a SKIP LOCKED`, [settings.daily_limit]);
    if (!account) {
      await client.query("ROLLBACK");
      return fail(res, 429, "All mailboxes have reached their daily limit or are unavailable.");
    }
    const { rows: [job] } = await client.query("INSERT INTO tottyn_mail.sends(account_id,recipient,sender_name,subject,body,status,started_at,claimed_at,queue_entered_at,smtp_started_at) VALUES ($1,$2,$3,$4,$5,'sending',now(),now(),now(),now()) RETURNING id",
      [account.id, recipient, senderName, subjectText, body]);
    await client.query("UPDATE tottyn_mail.accounts SET last_selected_at=now() WHERE id=$1", [account.id]);
    await client.query("COMMIT");
    client.release();
    clientReleased = true;
    const mail: MailSend = { ...account, job_id: String(job.id), recipient, sender_name: senderName, subject: subjectText, body };
    const stopHeartbeat = startMailboxHeartbeat(String(job.id));
    try {
      await sendMailboxMail(mail);
    } catch (error) {
      stopHeartbeat();
      const message = error instanceof Error ? error.message : "The SMTP server could not send this email.";
      const status = error instanceof MailboxSendError && error.disposition === "unknown" ? "unknown" : "failed";
      await postgres.query("UPDATE tottyn_mail.sends SET status=$2,outcome=$2,message=$3,finalized_at=clock_timestamp() WHERE id=$1 AND status='sending'", [job.id, status, message]);
      return fail(res, 502, message);
    } finally { stopHeartbeat(); }

    const completion = await postgres.connect();
    try {
      await completion.query("BEGIN");
      const { rows: [limits] } = await completion.query<{cooldown_min:number;cooldown_max:number}>(
        "SELECT cooldown_min,cooldown_max FROM tottyn_mail.settings FOR UPDATE");
      const cooldownSeconds = randomInt(limits.cooldown_min, limits.cooldown_max + 1);
      const acceptedAt=new Date();
      const sent = await completion.query("UPDATE tottyn_mail.sends SET status='sent',outcome='sent',sent_at=$2,smtp_accepted_at=$2,finalized_at=clock_timestamp(),message=NULL WHERE id=$1 AND status='sending'", [job.id,acceptedAt]);
      const removed = lead && sent.rowCount
        ? await removeLeadRecipient(completion, lead.fields.serialNumber, recipient, lead.version)
        : false;
      await completion.query(
        "UPDATE tottyn_mail.settings SET next_send_at=now()+$1::integer*interval '1 second',cooldown_seconds=$1",
        [cooldownSeconds]);
      await completion.query("COMMIT");
      return res.json({ status: "sent", cooldownSeconds, poolChanged: Boolean(lead && !removed) });
    } catch (error) {
      await completion.query("ROLLBACK");
      throw error;
    } finally { completion.release(); }
  } catch (error) {
    if (!clientReleased) await client.query("ROLLBACK");
    throw error;
  } finally { if (!clientReleased) client.release(); }
});

mailboxesRouter.patch("/settings", updateSendingSettings("settings"));

mailboxesRouter.put("/account", async (req, res) => {
  if (!requireRole(res, ["Developer"])) return;
  const input = req.body ?? {};
  const { id, password } = input;
  const preset =
    typeof input.preset === "string" && Object.hasOwn(presets, input.preset)
      ? presets[input.preset as keyof typeof presets]
      : null;
  if (input.preset !== undefined && !preset)
    return fail(res, 422, "Choose a supported SMTP provider.", ["provider"]);
  const port = preset ? 465 : input.port;
  if (id !== undefined && (typeof id !== "string" || !uuid.test(id)))
    return fail(res, 400, "Invalid mailbox.");
  const provider = preset?.provider ?? cleanText(input.provider, 100);
  const name = cleanText(input.name, 100);
  const email = cleanText(input.email, 254).toLowerCase();
  const host = preset?.host ?? cleanText(input.host, 253).toLowerCase();
  const username = preset ? email : cleanText(input.username, 254) || email;
  const fields = [
    ...(!provider ? ["provider"] : []),
    ...(!name ? ["name"] : []),
    ...(!emailPattern.test(email) ? ["email"] : []),
    ...(!hostname.test(host) ? ["host"] : []),
    ...(![465, 587, 2525].includes(port) ? ["port"] : []),
    ...(typeof password !== "string" ||
    password.length > 1024 ||
    (!id && !password.trim())
      ? ["password"]
      : []),
  ];
  if (fields.length)
    return fail(res, 422, "Check the highlighted SMTP settings.", fields);
  const secret = password ? encryptMailboxPassword(password) : null;
  if (password && !secret)
    return fail(
      res,
      503,
      "Mailbox encryption is unavailable. Set SMTP_ENCRYPTION_KEY in the backend.",
    );
  try {
    const values = [
      id ?? randomUUID(),
      provider,
      name,
      email,
      host,
      port,
      username,
      secret,
    ];
    const result = id
      ? await postgres.query(
          `UPDATE tottyn_mail.accounts a SET provider=$2,name=$3,email=$4,host=$5,port=$6,
          username=$7,secret=coalesce($8,secret),revision=revision+1 WHERE id=$1
          AND ($8::text IS NOT NULL OR (host=$5 AND port=$6 AND username=$7)) AND NOT EXISTS (
          SELECT 1 FROM tottyn_mail.tests WHERE account_id=a.id AND status IN ('queued','sending'))
          AND NOT EXISTS (SELECT 1 FROM tottyn_mail.sends WHERE account_id=a.id AND status='sending')
          AND NOT EXISTS (SELECT 1 FROM tottyn_mail.bulk_recipients WHERE account_id=a.id AND status IN ('queued','sending'))`,
          values,
        )
      : await postgres.query(
          "INSERT INTO tottyn_mail.accounts(id,provider,name,email,host,port,username,secret) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
          values,
        );
    if (!result.rowCount)
      return fail(
        res,
        409,
        "Mailbox is sending an email or requires a new app password for changed sign-in settings.",
      );
    if (id) invalidateMailboxTransport(id);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23505")
      return fail(res, 409, "This mailbox email is already saved.", ["email"]);
    throw error;
  }
  return res.sendStatus(204);
});

mailboxesRouter.delete("/account/:id", async (req, res) => {
  if (!requireRole(res, ["Developer"])) return;
  if (!uuid.test(req.params.id)) return fail(res, 400, "Invalid mailbox.");
  const { rowCount } = await postgres.query(
    `DELETE FROM tottyn_mail.accounts a WHERE id=$1 AND NOT EXISTS (
    SELECT 1 FROM tottyn_mail.tests WHERE account_id=a.id AND status IN ('queued','sending'))
    AND NOT EXISTS (SELECT 1 FROM tottyn_mail.sends WHERE account_id=a.id AND status='sending')
    AND NOT EXISTS (SELECT 1 FROM tottyn_mail.bulk_recipients WHERE account_id=a.id AND status IN ('queued','sending'))`,
    [req.params.id],
  );
  if (!rowCount) return fail(res, 409, "Mailbox is missing or currently sending an email.");
  invalidateMailboxTransport(req.params.id);
  return res.sendStatus(204);
});

mailboxesRouter.post("/account/:id/test", async (req, res) => {
  if (!requireRole(res, ["Developer"])) return;
  if (!mailboxKey())
    return fail(
      res,
      503,
      "Mailbox encryption is unavailable. Set SMTP_ENCRYPTION_KEY in the backend.",
    );
  if (!uuid.test(req.params.id)) return fail(res, 400, "Invalid mailbox.");
  const { rowCount } = await postgres.query(
    `INSERT INTO tottyn_mail.tests(account_id,revision)
    SELECT id,revision FROM tottyn_mail.accounts WHERE id=$1 FOR UPDATE
    ON CONFLICT DO NOTHING`,
    [req.params.id],
  );
  return rowCount
    ? res.sendStatus(202)
    : fail(res, 409, "Mailbox is missing or already has a pending test.");
});
