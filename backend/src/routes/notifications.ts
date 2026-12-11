import { Router } from "express";
import { postgres } from "../services/connections.ts";
import { readNotificationMetrics } from "../utils/notification-metrics.ts";
import { session } from "./auth.ts";

export const notificationsRouter = Router();
notificationsRouter.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const active = await session(req);
  if (!active) return res.sendStatus(401);
  if (active.role !== "Admin" && active.role !== "Tester") return res.sendStatus(403);
  res.locals.userId = active.id;
  next();
});

notificationsRouter.get("/", async (_req, res) => {
  const { rows } = await postgres.query(
    `SELECT n.id::text, kind, title, message, metrics, href, created_at AS timestamp,
       (r.notification_id IS NULL) AS unread
     FROM tottyn_notifications.items n
     LEFT JOIN tottyn_notifications.reads r ON r.notification_id=n.id AND r.user_id=$1
     ORDER BY n.id DESC LIMIT 30`, [res.locals.userId],
  );
  return res.json(rows.map((row) => ({ ...row, metrics: readNotificationMetrics(row.metrics) })));
});

notificationsRouter.post("/read", async (req, res) => {
  const ids: unknown = req.body?.ids;
  if (!Array.isArray(ids) || ids.length > 30 || !ids.every((id) => typeof id === "string" && /^\d{1,18}$/.test(id))) {
    return res.sendStatus(400);
  }
  await postgres.query(
    `INSERT INTO tottyn_notifications.reads (user_id, notification_id)
     SELECT $1, id FROM tottyn_notifications.items WHERE id=ANY($2::bigint[])
     ON CONFLICT DO NOTHING`, [res.locals.userId, ids],
  );
  return res.sendStatus(204);
});
