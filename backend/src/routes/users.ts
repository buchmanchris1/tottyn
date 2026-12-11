import { Router } from "express";
import { postgres } from "../services/connections.ts";
import { normalizeUsername, cleanText } from "../services/identity.ts";
import { hashPassword, validNewPassword } from "../services/password.ts";
import { session } from "./auth.ts";

const roles = new Set(["Admin", "Developer", "Tester"]);
const publicColumns = `id, username, first_name AS "firstName", last_name AS "lastName", email, role, true AS "passwordConfigured"`;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(res: import("express").Response, status: number, message: string, fields?: string[]) {
  return res.status(status).json({ error: { message, fields } });
}

function parseUser(body: Record<string, unknown>) {
  const name = cleanText(body.name, 201);
  const username = normalizeUsername(body.username);
  const email = cleanText(body.email, 254).toLowerCase();
  const role = cleanText(body.role, 32);
  const [firstName, ...lastParts] = name.split(/\s+/);
  const lastName = lastParts.join(" ");
  const invalid: string[] = [];
  if (!firstName || firstName.length > 100) invalid.push("name");
  if (lastName.length > 100) invalid.push("name");
  if (!username) invalid.push("username");
  if (!emailPattern.test(email)) invalid.push("email");
  if (!roles.has(role)) invalid.push("role");
  return invalid.length ? { invalid } : { firstName, lastName, username, email, role };
}

function handleConflict(error: unknown, res: import("express").Response) {
  if (error && typeof error === "object" && "code" in error && error.code === "23505") {
    const constraint = "constraint" in error ? error.constraint : "";
    if (constraint === "users_username_key") return fail(res, 409, "That username is already in use.", ["username"]);
    if (constraint === "users_email_key") return fail(res, 409, "That email address is already in use.", ["email"]);
    return fail(res, 409, "A user with those details already exists.");
  }
  throw error;
}

export const usersRouter = Router();
usersRouter.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
usersRouter.use(async (req, res, next) => {
  try {
  const active = await session(req);
  if (!active) return fail(res, 401, "Please log in.");
  if (active.role !== "Developer") return fail(res, 403, "Super administrator access is required.");
  res.locals.activeUser = active;
  next();
  } catch (error) { next(error); }
});

usersRouter.get("/", async (_req, res, next) => {
  try {
  const { rows } = await postgres.query(
    `SELECT ${publicColumns} FROM tottyn_auth.users ORDER BY lower(first_name), lower(last_name), id`,
  );
  return res.json({ users: rows.map((row) => ({ ...row, name: [row.firstName, row.lastName].filter(Boolean).join(" ") })) });
  } catch (error) { next(error); }
});

usersRouter.post("/", async (req, res, next) => {
  const parsed = parseUser(req.body ?? {});
  if ("invalid" in parsed) return fail(res, 400, "Correct the highlighted user details.", parsed.invalid);
  const { password, confirmPassword } = req.body ?? {};
  if (!validNewPassword(password) || password !== confirmPassword) {
    return fail(res, 400, "Use a password of at least 15 characters and confirm it.", ["password", "confirmPassword"]);
  }
  try {
    const { rows: [user] } = await postgres.query(
      `INSERT INTO tottyn_auth.users (username, first_name, last_name, email, role, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${publicColumns}`,
      [parsed.username, parsed.firstName, parsed.lastName, parsed.email, parsed.role, await hashPassword(password)],
    );
    return res.status(201).json({ user: { ...user, name: [user.firstName, user.lastName].filter(Boolean).join(" ") } });
  } catch (error) {
    try { return handleConflict(error, res); } catch (unhandled) { return next(unhandled); }
  }
});

usersRouter.patch("/:id", async (req, res, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) return fail(res, 400, "Invalid user id.");
  const parsed = parseUser(req.body ?? {});
  if ("invalid" in parsed) return fail(res, 400, "Correct the highlighted user details.", parsed.invalid);
  const { password = "", confirmPassword = "" } = req.body ?? {};
  if (password !== "" && (!validNewPassword(password) || password !== confirmPassword)) {
    return fail(res, 400, "Use a password of at least 15 characters and confirm it.", ["password", "confirmPassword"]);
  }
  const active = res.locals.activeUser as { id: string };
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(73190421)");
    const { rows: [current] } = await client.query<{ role: string }>("SELECT role FROM tottyn_auth.users WHERE id=$1 FOR UPDATE", [req.params.id]);
    if (!current) { await client.query("ROLLBACK"); return fail(res, 404, "User not found."); }
    if (current.role === "Admin" && parsed.role !== "Admin") {
      const { rows: [{ count }] } = await client.query<{ count: string }>("SELECT count(*) FROM tottyn_auth.users WHERE role='Admin'");
      if (Number(count) <= 1) { await client.query("ROLLBACK"); return fail(res, 409, "At least one administrator account must remain.", ["role"]); }
    }
    const passwordHash = password ? await hashPassword(password) : null;
    const { rows: [user] } = await client.query(
      `UPDATE tottyn_auth.users SET username=$2, first_name=$3, last_name=$4, email=$5, role=$6,
       password_hash=COALESCE($7, password_hash),
       credential_version=credential_version + CASE WHEN $7::text IS NOT NULL OR role IS DISTINCT FROM $6 THEN 1 ELSE 0 END
       WHERE id=$1 RETURNING ${publicColumns}`,
      [req.params.id, parsed.username, parsed.firstName, parsed.lastName, parsed.email, parsed.role, passwordHash],
    );
    await client.query("COMMIT");
    return res.json({ user: { ...user, name: [user.firstName, user.lastName].filter(Boolean).join(" ") } });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    try { return handleConflict(error, res); } catch (unhandled) { return next(unhandled); }
  } finally { client.release(); }
});

usersRouter.delete("/:id", async (req, res, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) return fail(res, 400, "Invalid user id.");
  const active = res.locals.activeUser as { id: string };
  if (active.id === req.params.id) return fail(res, 409, "You cannot delete your own administrator account.");
  const client = await postgres.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(73190421)");
    const { rows: [target] } = await client.query<{ role: string }>("SELECT role FROM tottyn_auth.users WHERE id=$1 FOR UPDATE", [req.params.id]);
    if (!target) { await client.query("ROLLBACK"); return fail(res, 404, "User not found."); }
    if (target.role === "Admin") {
      const { rows: [{ count }] } = await client.query<{ count: string }>("SELECT count(*) FROM tottyn_auth.users WHERE role='Admin'");
      if (Number(count) <= 1) { await client.query("ROLLBACK"); return fail(res, 409, "At least one administrator account must remain."); }
    }
    await client.query("DELETE FROM tottyn_auth.users WHERE id=$1", [req.params.id]);
    await client.query("COMMIT");
    return res.sendStatus(204);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return next(error);
  } finally { client.release(); }
});
