import type { Redis } from "ioredis";
import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { createAuthRouter } from "./routes/auth.ts";
import { usersRouter } from "./routes/users.ts";
import { mailProfilesRouter } from "./routes/mail-profiles.ts";
import { mailboxesRouter } from "./routes/mailboxes.ts";
import { serverBmailerRouter } from "./routes/server-bmailer.ts";
import { scraperRouter } from "./routes/scraper.ts";
import { notificationsRouter } from "./routes/notifications.ts";
import { mobileDevicesRouter } from "./routes/mobile-devices.ts";
import { env } from "./config/env.ts";
import { handleError, notFound } from "./middleware/errors.ts";
import { createRateLimiter } from "./middleware/rate-limit.ts";
import { dashboardRouter } from "./routes/dashboard.ts";
import { serviceAvailability, systemOperationsRouter } from "./routes/system-operations.ts";

export function createApp(redis: Redis) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxyHops || false);
  app.use((_request, response, next) => {
    response.locals.requestId = randomUUID();
    response.set("X-Request-Id", response.locals.requestId);
    next();
  });
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(createRateLimiter(redis));
  app.use(["/api/mailers/mailboxes/server","/api/mailboxes/server"], express.json({ limit: "8kb" }));
  app.use(express.json({ limit: "2mb" }));

  app.use("/api/auth", createAuthRouter(redis));
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/system-operations", systemOperationsRouter);
  app.use("/api/users", serviceAvailability("users"), usersRouter);
  app.use("/api/scraper", serviceAvailability("scraper"), scraperRouter);
  app.use(["/api/mailers/mailboxes", "/api/mailboxes"], serviceAvailability("mailboxes"), mailboxesRouter);
  app.use("/api/bmailers/server", serviceAvailability("bmailers"), serverBmailerRouter);
  app.use("/api/mail-profiles", serviceAvailability("mail-profiles"), mailProfilesRouter);
  app.use("/api/notifications", serviceAvailability("notifications"), notificationsRouter);
  app.use("/api/mobile/registration", createRateLimiter(redis, { name: "mobile-registration", limit: 20 }));
  app.use("/api/mobile", serviceAvailability("mobile"), mobileDevicesRouter);
  app.use(notFound);
  app.use(handleError);
  return app;
}
