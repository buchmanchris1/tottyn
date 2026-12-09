import pg from "pg";
import { Redis } from "ioredis";
import { env } from "../config/env.ts";
import { log } from "../utils/logger.ts";

const databaseUrl = new URL(env.databaseUrl);
databaseUrl.searchParams.set("sslmode", "verify-full");

export const postgres = new pg.Pool({
  connectionString: databaseUrl.href,
  max: 15,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  statement_timeout: 10000,
  query_timeout: 12000,
});

export const redis = new Redis(env.redisUrl, {
  lazyConnect: true,
  connectTimeout: 10000,
  commandTimeout: 5000,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
});

postgres.on("error", (error) => log("error", "postgres_connection_error", { code: "code" in error ? error.code : undefined }));
redis.on("error", (error: Error) => log("error", "redis_connection_error", { code: "code" in error ? error.code : undefined }));
