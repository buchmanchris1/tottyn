import type { Redis } from "ioredis";
import { rateLimit } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { env } from "../config/env.ts";

export function createRateLimiter(redis: Redis) {
  return rateLimit({
    windowMs: env.rateLimit.windowMs,
    limit: env.rateLimit.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    passOnStoreError: false,
    store: new RedisStore({
      prefix: env.rateLimit.prefix,
      sendCommand: async (command, ...args) => {
        try {
          return await redis.call(command, ...args) as RedisReply;
        } catch {
          throw Object.assign(new Error("Rate limiter unavailable"), { status: 503 });
        }
      },
    }),
    message: { error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." } },
  });
}
