import { Router, type RequestHandler } from "express";
import { env } from "../config/env.ts";
import { postgres, redis } from "../services/connections.ts";
import { log } from "../utils/logger.ts";
import { session } from "./auth.ts";

export const controlledServices = ["users", "scraper", "mailboxes", "bmailers", "mail-profiles", "notifications", "mobile"] as const;
type Service = (typeof controlledServices)[number];
const serviceKey = (service: Service) => env.rateLimit.prefix + "maintenance:" + service;

export function serviceAvailability(service: Service): RequestHandler {
  return async (_req, res, next) => {
    if (await redis.get(serviceKey(service))) {
      res.set("Cache-Control", "no-store");
      return res.status(503).json({ error: { code: "UNAVAILABLE", message: "This service is temporarily unavailable for maintenance." } });
    }
    next();
  };
}

async function probe(name: string, check: () => Promise<unknown>) {
  const started = performance.now();
  try {
    await check();
    return { name, healthy: true, latencyMs: Math.round(performance.now() - started) };
  } catch {
    return { name, healthy: false, latencyMs: null };
  }
}

export const systemOperationsRouter = Router();
systemOperationsRouter.use(async (req, res, next) => {
  res.locals.startedAt = performance.now();
  res.set("Cache-Control", "no-store");
  const actor = await session(req);
  if (!actor || actor.role !== "Developer") {
    return res.status(actor ? 403 : 401).json({ error: { message: "Developer access required." } });
  }
  res.locals.actorId = actor.id;
  next();
});

systemOperationsRouter.get("/", async (_req, res) => {
  const [db, cache, flags] = await Promise.all([
    probe("Database", () => postgres.query("SELECT 1")),
    probe("Redis", () => redis.ping()),
    redis.mget(...controlledServices.map(serviceKey)).catch(() => null),
  ]);
  return res.json({
    health: [db, cache, { name: "Backend", healthy: true, latencyMs: Math.round(performance.now() - res.locals.startedAt) }],
    services: controlledServices.map((name, index) => ({ name, enabled: flags ? !flags[index] : null })),
  });
});

systemOperationsRouter.patch("/", async (req, res) => {
  const { service, enabled } = req.body ?? {};
  const name = controlledServices.find((item) => item === service);
  if (!name || typeof enabled !== "boolean") {
    return res.status(400).json({ error: { message: "Choose a valid service and state." } });
  }
  if (enabled) await redis.del(serviceKey(name));
  else await redis.set(serviceKey(name), "1");
  log("info", "service_availability_changed", { actorId: res.locals.actorId, service: name, enabled });
  return res.json({ name, enabled });
});

systemOperationsRouter.delete("/", async (_req, res) => {
  const result = await postgres.query(`
    WITH cleared AS (DELETE FROM tottyn_analytics.daily),
    marker AS (
      INSERT INTO tottyn_analytics.reset_marker(singleton, cleared_at) VALUES (true, clock_timestamp())
      ON CONFLICT (singleton) DO UPDATE SET cleared_at=EXCLUDED.cleared_at
    )
    DELETE FROM tottyn_auth.sessions WHERE expires_at <= now()
  `);
  log("info", "database_cleanup_completed", { actorId: res.locals.actorId, count: result.rowCount });
  return res.json({ removed: result.rowCount ?? 0 });
});
