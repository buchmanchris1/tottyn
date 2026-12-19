import { runStatusWorker } from "./services/bmailer-sync.ts";
import { createServer, type Server } from "node:http";
import { createApp } from "./app.ts";
import { env } from "./config/env.ts";
import { postgres, redis } from "./services/connections.ts";
import { log } from "./utils/logger.ts";
import { closeMailboxTransports, mailboxKey, runMailboxQueue } from "./services/mailboxes.ts";
import { runScraper } from "./services/scraper-worker.ts";
import { runMobilePush } from "./services/mobile-push-worker.ts";
import { runBulkMailQueue } from "./services/bulk-mail-worker.ts";

let server: Server | undefined;
let stopping = false;
const workerAbort = new AbortController();
let worker: Promise<void> | undefined;

async function shutdown(reason: string, exitCode = 0) {
  if (stopping) return;
  stopping = true;
  workerAbort.abort();
  process.exitCode = exitCode;
  log("info", "server_stopping", { reason });
  const deadline = setTimeout(() => process.exit(1), 15000);
  deadline.unref();

  try {
    const activeServer = server;
    if (activeServer?.listening) {
      await new Promise<void>((resolve, reject) => {
        activeServer.close((error) => error ? reject(error) : resolve());
      });
    }
  } finally {
    await worker;
    closeMailboxTransports();
    redis.disconnect();
    await postgres.end();
    clearTimeout(deadline);
  }
}

function stop(reason: string, exitCode = 0) {
  void shutdown(reason, exitCode).catch(() => {
    log("error", "shutdown_failed");
    process.exitCode = 1;
  });
}

process.once("SIGTERM", () => stop("SIGTERM"));
process.once("SIGINT", () => stop("SIGINT"));

let stage = "postgres";
try {
  await postgres.query("SELECT 1");
  if (!stopping) {
    stage = "redis";
    await redis.connect();
    await redis.ping();
  }
  if (!stopping) {
    stage = "http";
    server = createServer({ requestTimeout: 60000, headersTimeout: 10000, keepAliveTimeout: 5000 }, createApp(redis));
    server.once("error", (error) => {
      log("error", "http_server_error", { code: error instanceof Error && "code" in error ? error.code : undefined });
      stop("http_server_error", 1);
    });
    server.listen(env.port, () => {
      const workers = [runScraper(redis, workerAbort.signal), runBulkMailQueue(workerAbort.signal)];
      if (process.env.BMAILER_SYNC_ENABLED === "1") workers.push(runStatusWorker(workerAbort.signal));
      if (mailboxKey()) workers.push(runMailboxQueue(workerAbort.signal));
      if (process.env.MOBILE_PUSH_ENABLED === "1") workers.push(runMobilePush(workerAbort.signal));
      worker = Promise.all(workers).then(() => undefined);
      log("info", "server_listening", { port: env.port });
    });
  }
} catch (error) {
  log("error", "startup_failed", { stage, code: error instanceof Error && "code" in error ? error.code : undefined });
  stop("startup_failed", 1);
}
