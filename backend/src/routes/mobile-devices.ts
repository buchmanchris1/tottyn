import { createHash } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { postgres } from "../services/connections.ts";
import { session } from "./auth.ts";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const activePending = "created_at > now() - interval '24 hours'";
const fail = (res: Response, status: number, message: string) =>
  res.status(status).json({ error: { message } });

function deviceHash(req: Request) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.get("authorization") ?? "")?.[1];
  return token ? createHash("sha256").update(token).digest("hex") : null;
}

function validToken(platform: string, token: unknown): token is string {
  if (typeof token !== "string") return false;
  return platform === "ios" ? /^(?:[a-f0-9]{2}){16,256}$/i.test(token)
    : /^[A-Za-z0-9_:\-]{20,4096}$/.test(token);
}

const isDuplicate = (error: unknown) => typeof error === "object" && error !== null &&
  "code" in error && error.code === "23505";

export const mobileDevicesRouter = Router();
mobileDevicesRouter.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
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
    await postgres.query(
      `DELETE FROM tottyn_mobile.devices
       WHERE user_id IS NULL AND revoked_at IS NULL AND NOT (${activePending})`,
    );
    const { rows: [device] } = await postgres.query(
      `INSERT INTO tottyn_mobile.devices AS d(secret_hash, platform, push_token)
       SELECT $1::text, $2::text, $3::text
       WHERE $3::text IS NOT NULL OR EXISTS (
         SELECT 1 FROM tottyn_mobile.devices WHERE secret_hash=$1
       )
       ON CONFLICT (secret_hash) DO UPDATE SET push_token=excluded.push_token, last_seen_at=now()
       WHERE d.platform=excluded.platform AND d.revoked_at IS NULL
         AND (d.user_id IS NULL OR (d.approved_at IS NOT NULL AND EXISTS (
           SELECT 1 FROM tottyn_auth.users u WHERE u.id=d.user_id AND u.role='Admin'
         )))
       RETURNING id, approved_at IS NOT NULL AS approved`, [digest, platform, pushToken],
    );
    if (!device) return fail(res, 403, "Device registration is inactive.");
    return res.json({ id: device.id, status: device.approved ? "approved" : "pending" });
  } catch (error) {
    if (isDuplicate(error)) return fail(res, 409, "Revoke the previous device entry before registering again.");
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

mobileDevicesRouter.get("/admin/devices", async (_req, res) => {
  const { rows } = await postgres.query(
    `SELECT id, upper(right(id::text, 8)) AS "deviceCode", platform,
       created_at AS "createdAt", last_seen_at AS "lastSeenAt", approved_at AS "approvedAt",
       revoked_at AS "revokedAt", (approved_at IS NOT NULL AND push_token IS NOT NULL
         AND revoked_at IS NULL) AS enabled
     FROM tottyn_mobile.devices
     WHERE user_id=$1 OR (user_id IS NULL AND revoked_at IS NULL AND ${activePending})
     ORDER BY created_at DESC`, [res.locals.userId],
  );
  return res.json(rows);
});

mobileDevicesRouter.post("/admin/devices/:id/approve", async (req, res) => {
  if (!uuid.test(req.params.id)) return fail(res, 400, "Invalid device ID.");
  const result = await postgres.query(
    `UPDATE tottyn_mobile.devices SET user_id=$2, approved_at=coalesce(approved_at, now())
     WHERE id=$1 AND revoked_at IS NULL
       AND (user_id=$2 OR (user_id IS NULL AND ${activePending} AND push_token IS NOT NULL))`,
    [req.params.id, res.locals.userId],
  );
  if (!result.rowCount) return fail(res, 404, "Eligible device not found.");
  return res.sendStatus(204);
});

mobileDevicesRouter.delete("/admin/devices/:id", async (req, res) => {
  if (!uuid.test(req.params.id)) return fail(res, 400, "Invalid device ID.");
  const result = await postgres.query(
    `UPDATE tottyn_mobile.devices SET revoked_at=coalesce(revoked_at, now()), push_token=NULL
     WHERE id=$1 AND (user_id=$2 OR user_id IS NULL)`, [req.params.id, res.locals.userId],
  );
  if (!result.rowCount) return fail(res, 404, "Device not found.");
  return res.sendStatus(204);
});
