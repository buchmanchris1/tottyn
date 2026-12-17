import assert from "node:assert/strict";
import { Resolver } from "node:dns/promises";
import { test } from "node:test";
import nodemailer from "nodemailer";

process.env.DATABASE_URL = "postgres://localhost/test";
process.env.REDIS_URL = "rediss://localhost";
process.env.SMTP_ENCRYPTION_KEY = "ab".repeat(32);
delete process.env.BMAILER_INTERVAL_DEFAULT_MS;
delete process.env.BMAILER_INTERVAL_MAILBOX_TEST_MS;
const { postgres } = await import("../src/services/connections.ts");
const { closeMailboxTransports, encryptMailboxPassword } = await import("../src/services/mailboxes.ts");
const { runBulkMailQueue } = await import("../src/services/bulk-mail-worker.ts");

const { bulkMailPolicy } = await import("../src/services/bulk-mail-policy.ts");

test("unapproved delivery stops before any claim or SMTP connection", async t => {
  const connect = t.mock.method(postgres, "connect", async () => { throw new Error("unexpected claim"); });
  const transport = t.mock.method(nodemailer, "createTransport", () => { throw new Error("unexpected SMTP"); });
  await runBulkMailQueue(AbortSignal.timeout(100));
  assert.equal(connect.mock.callCount(), 0);
  assert.equal(transport.mock.callCount(), 0);
});

for (const [reply, command, attempts, status, delay, pause, draw] of [
  ["550 5.4.6", "DATA", 0, "review", 30000, true, 0],
  ["550 5.1.1", "RCPT TO", 0, "review", 90000, false, 0.999999],
  ["451 4.3.0", "DATA", 2, "queued", 120000, false, 0.5],
  ["451 4.3.0", "DATA", 4, "review", 300000, false, 0.9],
  ["", "DATA", 0, "sent", 60000, false, 0.5],
  ["", "DATA", 1, "sent", 75000, false, 0.5],
]) {
  test(`bulk worker ${reply || "success"} after ${attempts} attempts`, async t => {
    const hold = bulkMailPolicy.deliveryHold;
    bulkMailPolicy.deliveryHold = null;
    t.after(() => { bulkMailPolicy.deliveryHold = hold; });
    t.mock.method(Math, "random", () => draw);
    if (!reply && attempts === 1) {
      process.env.BMAILER_INTERVAL_MAILBOX_TEST_MS = "45000";
      t.after(() => { delete process.env.BMAILER_INTERVAL_MAILBOX_TEST_MS; });
    }
    const controller = new AbortController();
    const calls = [];
    const now = new Date();
    let job = { id: "test", run_id: "run", recipient_id: "1", attempts, queue_entered_at: now,
      next_attempt_at: now, bulk_next_send_at: now, host: "smtp.example.org",
      secret: encryptMailboxPassword("dummy"), email: "sender@example.org", recipient: "test@example.org" };
    const query = async (sql, params) => {
      calls.push({ sql, params });
      let rows = [];
      if (sql.startsWith("SELECT r.id") && job) {
        rows = [job];
        job = null;
      }
      if (sql.includes("RETURNING id")) rows = [{ id: 1 }];
      if (sql.includes("RETURNING run_id")) rows = [{ run_id: "run" }];
      if (sql.includes("SELECT target, halfway")) rows = [{ target: 20, status: "running" }];
      if (sql.includes("AS cancelled")) rows = [{ queued: 19, sending: 0, sent: 0, review: 1, cancelled: 0 }];
      return { rows, rowCount: 1 };
    };
    t.mock.method(postgres, "connect", async () => ({ query, release() {} }));
    t.mock.method(postgres, "query", query);
    t.mock.method(Resolver.prototype, "resolve4", async () => ["1.1.1.1"]);
    t.mock.method(Resolver.prototype, "resolve6", async () => []);
    t.mock.method(nodemailer, "createTransport", () => ({
      close() {},
      async sendMail() {
        controller.abort();
        if (reply) throw Object.assign(new Error(), { command, responseCode: Number(reply.slice(0,3)), response: reply });
        return { accepted: ["test@example.org"] };
      },
    }));
    t.after(closeMailboxTransports);
    await runBulkMailQueue(AbortSignal.any([controller.signal, AbortSignal.timeout(2000)]));
    const find = fragment => calls.find(call => call.sql.includes(fragment));
    assert.equal(find("SET status=$3,message").params[2], status);
    assert.equal(find("SET bulk_next_send_at").params[1], delay);
    assert.equal(Boolean(find("SET status='paused'")), pause);
    assert.equal(Boolean(find("INSERT INTO tottyn_notifications")), pause);
    assert.equal(find("ROLLBACK"), undefined);
  });
}
