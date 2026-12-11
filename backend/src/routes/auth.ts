import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { Redis } from "ioredis";
import { env } from "../config/env.ts";
import { postgres } from "../services/connections.ts";
import { normalizeUsername, readProfile } from "../services/identity.ts";
import { hashPassword, validNewPassword, verifyPassword } from "../services/password.ts";

const columns = 'u.id, u.username, u.first_name AS "firstName", u.last_name AS "lastName", u.email, u.role';
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

interface Profile {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "Admin" | "Developer" | "Tester";
}

function tokenHash(request: Request) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(request.get("authorization") ?? "");
  return match ? digest(match[1]) : null;
}

function fail(response: Response, status: number, message: string, fields?: string[]) {
  return response.status(status).json({ error: { message, fields } });
}

export async function session(request: Request) {
  const token = tokenHash(request);
  if (!token) return undefined;
  const result = await postgres.query<Profile & { expiresAt: Date; password_hash: string }>(
    `SELECT ${columns}, s.expires_at AS "expiresAt", u.password_hash
     FROM tottyn_auth.sessions s JOIN tottyn_auth.users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()
       AND s.credential_version = u.credential_version`, [token],
  );
  return result.rows[0];
}

function publicSession({ id, username, firstName, lastName, email, role, expiresAt }: Profile & { expiresAt: Date }) {
  return { profile: { id, username, firstName, lastName, email, role }, expiresAt };
}

export function createAuthRouter(redis: Redis) {
  const router = Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  router.post("/login", async (req, res) => {
    const username = normalizeUsername(req.body?.username);
    const password: unknown = req.body?.password;
    if (!username || typeof password !== "string" || !password || password.length > 256) {
      return fail(res, 401, "Invalid username or password.");
    }
    const key = env.rateLimit.prefix + "login:" + digest(username);
    const attempts = await redis.eval(
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return n",
      1, key, 900,
    ).catch(() => {
      throw Object.assign(new Error("Login rate limiter unavailable"), { status: 503 });
    });
    if (Number(attempts) > 10) return fail(res, 429, "Too many attempts. Try again in 15 minutes.");
    const { rows: [user] } = await postgres.query<Profile & { password_hash: string; credential_version: number }>(
      `SELECT ${columns}, u.password_hash, u.credential_version FROM tottyn_auth.users u WHERE u.username = $1`, [username],
    );
    if (!(await verifyPassword(password, user?.password_hash)) || !user) {
      return fail(res, 401, "Invalid username or password.");
    }
    const token = randomBytes(32).toString("hex");
    const { rows: [created] } = await postgres.query<{ expiresAt: Date }>(
      `INSERT INTO tottyn_auth.sessions (token_hash, user_id, credential_version, expires_at)
       SELECT $1, id, credential_version, now() + interval '8 hours'
       FROM tottyn_auth.users WHERE id = $2 AND credential_version = $3
       RETURNING expires_at AS "expiresAt"`, [digest(token), user.id, user.credential_version],
    );
    if (!created) return fail(res, 401, "Invalid username or password.");
    await postgres.query("DELETE FROM tottyn_auth.sessions WHERE expires_at <= now()");
    return res.json({ token, ...publicSession({ ...user, ...created }) });
  });

  router.get("/session", async (req, res) => {
    const active = await session(req);
    if (!active) return fail(res, 401, "Please log in.");
    return res.json(publicSession(active));
  });

  router.post("/logout", async (req, res) => {
    const token = tokenHash(req);
    if (token) await postgres.query("DELETE FROM tottyn_auth.sessions WHERE token_hash = $1", [token]);
    return res.sendStatus(204);
  });

  router.patch("/profile", async (req, res) => {
    const active = await session(req);
    if (!active) return fail(res, 401, "Please log in.");
    const invalid: string[] = [];
    const profile = readProfile(req.body ?? {}, invalid);
    if (!profile) return fail(res, 400, "Enter valid name and email details.", invalid);
    const requestedUsername = req.body?.username;
    const username = requestedUsername === undefined ? null : normalizeUsername(requestedUsername);
    if (username === "") {
      return fail(res, 400, "Enter a username of up to 64 characters starting with a letter or number. Use only letters, numbers, dots, underscores, or hyphens.", ["username"]);
    }
    try {
      const { rows: [updated] } = await postgres.query<Profile>(
        `UPDATE tottyn_auth.users u SET first_name=$2, last_name=$3, email=$4, username=COALESCE($6, u.username)
         WHERE id=$1 AND EXISTS (SELECT 1 FROM tottyn_auth.sessions s WHERE s.token_hash=$5
         AND s.user_id=u.id AND s.credential_version=u.credential_version AND s.expires_at > now())
         RETURNING ${columns}`,
        [active.id, profile.firstName, profile.lastName, profile.email, tokenHash(req), username],
      );
      return updated ? res.json(updated) : fail(res, 401, "Please log in.");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505") {
        if ("constraint" in error && error.constraint === "users_username_key") {
          return fail(res, 409, "That username is already in use.", ["username"]);
        }
        return fail(res, 409, "That email address is already in use.", ["email"]);
      }
      throw error;
    }
  });

  router.post("/password", async (req, res) => {
    const active = await session(req);
    if (!active) return fail(res, 401, "Please log in.");
    const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
    if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 256 ||
        !validNewPassword(newPassword) || newPassword !== confirmPassword || currentPassword === newPassword) {
      return fail(res, 400, "Use a different password of at least 15 characters and confirm it.");
    }
    if (!(await verifyPassword(currentPassword, active.password_hash))) {
      return fail(res, 400, "Current password is incorrect.");
    }
    const result = await postgres.query(
      `UPDATE tottyn_auth.users u SET password_hash=$3, credential_version=credential_version+1
       WHERE id=$1 AND password_hash=$2 AND EXISTS
       (SELECT 1 FROM tottyn_auth.sessions s WHERE s.token_hash=$4 AND s.user_id=u.id
        AND s.credential_version=u.credential_version AND s.expires_at > now())`,
      [active.id, active.password_hash, await hashPassword(newPassword), tokenHash(req)],
    );
    return result.rowCount ? res.sendStatus(204) : fail(res, 401, "Please log in again.");
  });

  return router;
}
