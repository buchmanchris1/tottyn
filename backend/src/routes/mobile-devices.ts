import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { postgres } from "../services/connections.ts";
import { session } from "./auth.ts";

const secret = () => randomBytes(32).toString("hex");
const isSecret = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail = (res: Response, status: number, message: string) =>
  res.status(status).json({ error: { message } });

function deviceHash(req: Request) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.get("authorization") ?? "")?.[1];
  return token ? hash(token) : null;
}

function validToken(platform: unknown, token: unknown): token is string {
  if (typeof token !== "string") return false;
  if (platform === "ios") return /^(?:[a-f0-9]{2}){16,256}$/i.test(token);
  return platform === "android" && /^[A-Za-z0-9_:\-]{20,4096}$/.test(token);
}

const isDuplicate = (error: unknown) => typeof error === "object" && error !== null &&
  "code" in error && error.code === "23505";

export const mobileDevicesRouter = Router();
mobileDevicesRouter.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

mobileDevicesRouter.post("/register", async (req, res) => {
  const { code, platform, pushToken } = req.body ?? {};
  if (!isSecret(code) || !validToken(platform, pushToken)) {
    return fail(res, 400, "Invalid provisioning code or native push token.");
  }
  const credential = secret();
  try {
    const { rows } = await postgres.query(
      `WITH approval AS (
         DELETE FROM tottyn_mobile.provisioning p USING tottyn_auth.users u
         WHERE p.secret_hash=$1 AND p.expires_at > now()
           AND u.id=p.user_id AND u.role='Admin'
         RETURNING p.user_id
       )
       INSERT INTO tottyn_mobile.devices(user_id, secret_hash, platform, push_token)
       SELECT user_id, $2, $3, $4 FROM approval RETURNING id`,
      [hash(code), hash(credential), platform, pushToken],
    );
    if (!rows.length) return fail(res, 401, "This provisioning link is invalid, expired or already used.");
    return res.status(201).json({ id: rows[0].id, credential });
  } catch (error) {
    if (isDuplicate(error)) return fail(res, 409, "Revoke the existing registration for this device first.");
    throw error;
  }
});

mobileDevicesRouter.put("/registration", async (req, res) => {
  const digest = deviceHash(req);
  if (!digest) return fail(res, 401, "Device authorization required.");
  const { platform, pushToken } = req.body ?? {};
  if ((platform !== "ios" && platform !== "android") ||
      (pushToken !== null && !validToken(platform, pushToken))) {
    return fail(res, 400, "Invalid native push token.");
  }
  try {
    const result = await postgres.query(
      `UPDATE tottyn_mobile.devices d SET push_token=$3, last_seen_at=now()
       FROM tottyn_auth.users u WHERE d.secret_hash=$1 AND d.platform=$2
       AND d.revoked_at IS NULL AND u.id=d.user_id AND u.role='Admin'`,
      [digest, platform, pushToken],
    );
    if (!result.rowCount) return fail(res, 401, "Device registration is no longer active.");
    return res.sendStatus(204);
  } catch (error) {
    if (isDuplicate(error)) return fail(res, 409, "This push token is assigned to another device.");
    throw error;
  }
});

mobileDevicesRouter.use("/admin", async (req, res, next) => {
  const active = await session(req);
  if (!active) return fail(res, 401, "Sign in as an administrator.");
  if (active.role !== "Admin") return fail(res, 403, "Administrator access required.");
  res.locals.userId = active.id;
  next();
});

mobileDevicesRouter.post("/admin/provision", async (_req, res) => {
  const linkOrigin = process.env.MOBILE_LINK_ORIGIN;
  const link = linkOrigin
    ? new URL("/mobile/provision", linkOrigin)
    : new URL("tottyn://provision");
  if ((linkOrigin && (link.protocol !== "https:" || link.username || link.password)) ||
      (!linkOrigin && process.env.NODE_ENV === "production")) {
    return fail(res, 503, "Set a verified HTTPS provisioning link origin.");
  }
  const code = secret();
  const { rows: [approval] } = await postgres.query(
    `WITH expired AS (DELETE FROM tottyn_mobile.provisioning WHERE expires_at <= now())
     INSERT INTO tottyn_mobile.provisioning(secret_hash, user_id, expires_at)
     VALUES ($1, $2, now()+interval '10 minutes') RETURNING expires_at AS "expiresAt"`,
    [hash(code), res.locals.userId],
  );
  link.hash = new URLSearchParams({ code }).toString();
  return res.status(201).json({ link: link.href, expiresAt: approval.expiresAt });
});

mobileDevicesRouter.get("/admin/devices", async (_req, res) => {
  const { rows } = await postgres.query(
    `SELECT id, platform, created_at AS "createdAt", last_seen_at AS "lastSeenAt",
       revoked_at AS "revokedAt", (push_token IS NOT NULL) AS enabled
     FROM tottyn_mobile.devices WHERE user_id=$1 ORDER BY created_at DESC`, [res.locals.userId],
  );
  return res.json(rows);
});

mobileDevicesRouter.delete("/admin/devices/:id", async (req, res) => {
  if (!uuid.test(req.params.id)) return fail(res, 400, "Invalid device ID.");
  const result = await postgres.query(
    `UPDATE tottyn_mobile.devices SET revoked_at=coalesce(revoked_at, now()), push_token=NULL
     WHERE id=$1 AND user_id=$2`, [req.params.id, res.locals.userId],
  );
  if (!result.rowCount) return fail(res, 404, "Device not found.");
  return res.sendStatus(204);
});
