import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { postgres } from "../services/connections.ts";
import { cleanText } from "../services/identity.ts";
import { encryptMailboxPassword, mailboxKey } from "../services/mailboxes.ts";
import { session } from "./auth.ts";

export const mailboxesRouter = Router();
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const emailPattern =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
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
  if (active.role !== "Admin")
    return fail(res, 403, "Only administrators can manage mailboxes.");
  next();
});

mailboxesRouter.get("/", async (_req, res) => {
  const [accounts, settings] = await Promise.all([
    postgres.query(`SELECT a.id,a.provider,a.name,a.email,a.host,a.port,a.username,
        t.status,t.message AS "testMessage"
      FROM tottyn_mail.accounts a LEFT JOIN LATERAL (
        SELECT status,message FROM tottyn_mail.tests WHERE account_id=a.id AND revision=a.revision
        ORDER BY id DESC LIMIT 1
      ) t ON true ORDER BY a.name,a.id`),
    postgres.query(`SELECT daily_limit AS "dailyLimit",cooldown_min AS "cooldownMin",cooldown_max AS "cooldownMax"
      FROM tottyn_mail.settings`),
  ]);
  return res.json({ accounts: accounts.rows, settings: settings.rows[0] });
});

mailboxesRouter.patch("/settings", async (req, res) => {
  const { dailyLimit, cooldownMin, cooldownMax } = req.body ?? {};
  if (
    !Number.isInteger(dailyLimit) ||
    dailyLimit < 1 ||
    dailyLimit > 100000 ||
    !Number.isInteger(cooldownMin) ||
    !Number.isInteger(cooldownMax) ||
    cooldownMin < 30 ||
    cooldownMax > 90 ||
    cooldownMin > cooldownMax
  ) {
    return fail(
      res,
      422,
      "Enter a daily limit from 1 to 100,000 and a cooldown range from 30 to 90 seconds.",
    );
  }
  await postgres.query(
    "UPDATE tottyn_mail.settings SET daily_limit=$1,cooldown_min=$2,cooldown_max=$3",
    [dailyLimit, cooldownMin, cooldownMax],
  );
  return res.sendStatus(204);
});

mailboxesRouter.put("/account", async (req, res) => {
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
          SELECT 1 FROM tottyn_mail.tests WHERE account_id=a.id AND status IN ('queued','sending'))`,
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
        "Mailbox has a pending test or requires a new app password for changed sign-in settings.",
      );
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23505")
      return fail(res, 409, "This mailbox email is already saved.", ["email"]);
    throw error;
  }
  return res.sendStatus(204);
});

mailboxesRouter.delete("/account/:id", async (req, res) => {
  if (!uuid.test(req.params.id)) return fail(res, 400, "Invalid mailbox.");
  const { rowCount } = await postgres.query(
    `DELETE FROM tottyn_mail.accounts a WHERE id=$1 AND NOT EXISTS (
    SELECT 1 FROM tottyn_mail.tests WHERE account_id=a.id AND status='sending')`,
    [req.params.id],
  );
  return rowCount
    ? res.sendStatus(204)
    : fail(res, 409, "Mailbox is missing or currently sending a test.");
});

mailboxesRouter.post("/account/:id/test", async (req, res) => {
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
