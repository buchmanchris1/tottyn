function integer(name: string, fallback: number, min: number, max: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`Invalid ${name}`);
  }
  return value;
}

function connectionUrl(name: string, protocols: string[]) {
  try {
    const value = new URL(process.env[name] ?? "");
    if (value.hostname && protocols.includes(value.protocol)) return value.href;
  } catch {
    // Report the setting name without exposing credentials.
  }
  throw new Error(`Invalid ${name}`);
}

const nodeEnv = process.env.NODE_ENV ?? "development";
if (!["development", "test", "production"].includes(nodeEnv)) {
  throw new Error("Invalid NODE_ENV");
}
const corsOrigins = (process.env.CORS_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
for (const origin of corsOrigins) {
  if (!/^https?:\/\//.test(origin) || URL.parse(origin)?.origin !== origin) {
    throw new Error("CORS_ORIGINS must contain exact HTTP or HTTPS origins");
  }
}

export const env = {
  port: integer("PORT", 4000, 1, 65535),
  databaseUrl: connectionUrl("DATABASE_URL", ["postgres:", "postgresql:"]),
  redisUrl: connectionUrl("REDIS_URL", ["rediss:"]),
  rateLimit: {
    windowMs: integer("RATE_LIMIT_WINDOW_MS", 60000, 1000, 86400000),
    limit: integer("RATE_LIMIT_MAX_REQUESTS", 120, 1, 100000),
    prefix: process.env.RATE_LIMIT_KEY_PREFIX || `tottyn:${nodeEnv}:http:`,
  },
  trustProxyHops: integer("TRUST_PROXY_HOPS", 0, 0, 10),
  corsOrigins,
};
