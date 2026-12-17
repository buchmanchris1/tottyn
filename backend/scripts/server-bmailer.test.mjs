import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once, EventEmitter } from "node:events";
import { Resolver } from "node:dns/promises";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import express from "express";
import nodemailer from "nodemailer";
import { serverChecks, serverSnapshot, deliveryHold } from "../src/services/server-mail.ts";

process.env.DATABASE_URL = "postgres://localhost/test";
process.env.REDIS_URL = "rediss://localhost";
const { postgres } = await import("../src/services/connections.ts");
const { serverBmailerRouter } = await import("../src/routes/server-bmailer.ts");
const { mailboxesRouter } = await import("../src/routes/mailboxes.ts");

test("connectivity, health and readiness do not establish delivery", () => {
  assert.equal(serverChecks(null, null).connectivity, "untested");
  assert.equal(serverChecks(0, 0).connectivity, "unreachable");
  assert.equal(serverChecks(503, 503).connectivity, "reachable");
  assert.equal(serverChecks(204, 200).readiness, "not_ready");
  assert.deepEqual(serverChecks(204, 204), {
    connectivity: "reachable", health: "healthy", readiness: "ready",
    deliveryAuthorized: false, deliveryTest: "unverified", deliveryHold,
  });
});

test("server diagnostics, campaign safeguards and reporting in isolated PostgreSQL", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec("CREATE SCHEMA tottyn_mail; CREATE SCHEMA tottyn_scraper; CREATE TABLE tottyn_scraper.leads(details jsonb)");
  const schema = await readFile(new URL("../src/db/server-apis.sql", import.meta.url), "utf8");
  await db.exec(schema);
  await db.exec(schema);
  const id = randomUUID();
  await db.query("INSERT INTO tottyn_mail.server_apis(id,name,api,status) VALUES ($1,'Example','https://example.invalid/private-path','passed')", [id]);
  await db.query("INSERT INTO tottyn_mail.server_daily_usage VALUES ($1,current_date,17),($1,current_date-1,25)", [id]);
  await db.exec(`INSERT INTO tottyn_scraper.leads VALUES
    ('{"correspondentEmail":" A@example.invalid "}'::jsonb),
    ('{"correspondentEmails":["a@example.invalid","b@example.invalid","bad","c@example.invalid","d@example.invalid"]}'::jsonb);
    INSERT INTO tottyn_mail.server_suppressions(email,reason) VALUES ('b@example.invalid','manual')`);
  const snapshot = await serverSnapshot(db);
  assert.deepEqual(snapshot.pool, { leads: 2, uniqueAddresses: 4, recipients: 3, suppressed: 1 });
  assert.deepEqual(snapshot.quota, { dailyLimit: 1000, serverCount: 1, limit: 1000, used: 17, sent: 17, remaining: 0 });

  t.mock.method(Resolver.prototype, "resolve4", async () => ["8.8.8.8"]);
  t.mock.method(Resolver.prototype, "resolve6", async () => []);
  let readiness = 503;
  const probe = t.mock.method(https, "get", (url, options, callback) => {
    assert.equal(options.headers, undefined);
    const statusCode = url.pathname.endsWith("/health") ? 204 : readiness;
    queueMicrotask(() => callback({ statusCode, destroy() {} }));
    return new EventEmitter();
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  const sendMail = t.mock.fn(async ({ to }) => ({ accepted: [to], messageId: randomUUID() }));
  t.mock.method(nodemailer, "createTransport", () => ({ sendMail }));
  let role = "Admin";
  t.mock.method(postgres, "query", async (sql, args) => {
    if (sql.includes("tottyn_auth.sessions")) return { rows: [{ role }] };
    const result = await db.query(sql, args);
    return { ...result, rowCount: result.affectedRows || result.rows.length };
  });
  const app = express().use(express.json()).use("/bulk", serverBmailerRouter).use("/mail", mailboxesRouter);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const request = (path, method = "GET", body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers: { Authorization: "Bearer " + "a".repeat(64), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal((await request("/mail/server")).status, 403);
  assert.equal((await (await request("/bulk")).json()).deliveryAuthorized, false);
  for (const path of ["/bulk/run", "/bulk/run", "/bulk/review/1/retry", "/bulk/reset"]) {
    assert.equal((await request(path, "POST", {})).status, 409);
  }
  assert.equal((await request("/bulk/run/1", "PATCH", { action: "resume" })).status, 409);
  role = "Developer";
  assert.equal((await request("/bulk")).status, 403);
  const [item] = await (await request("/mail/server")).json();
  assert.equal(item.connectivity, "untested");
  assert.equal(item.usedToday, 17);
  assert.equal(item.origin, "https://example.invalid");
  assert.ok(!JSON.stringify(item).includes("private-path"));
  assert.equal((await request("/mail/server","PUT",{name:"Test",api:"https://example.invalid",token:"dummy"})).status,422);
  assert.equal((await request("/mail/server/" + id + "/test", "POST", { kind: "delivery" })).status, 409);
  assert.equal(probe.mock.callCount(), 0);
  const diagnostics = () => request("/mail/server/" + id + "/test", "POST", { kind: "diagnostics" });
  assert.equal((await diagnostics()).status, 502);
  const [partial] = await (await request("/mail/server")).json();
  assert.equal(partial.health, "healthy");
  assert.equal(partial.readiness, "not_ready");
  readiness = 204;
  assert.deepEqual(await (await diagnostics()).json(), serverChecks(204, 204));
  assert.equal(probe.mock.callCount(), 4);
  assert.equal(sendMail.mock.callCount(), 0);
  assert.equal((await db.query("SELECT id FROM tottyn_mail.server_campaigns")).rows.length, 0);

  const key = randomUUID();
  const reserve = hash => db.query("SELECT * FROM tottyn_mail.reserve_server_campaign($1,$2,$3)", [randomUUID(), key, hash]);
  const results = (await Promise.all([reserve("a".repeat(64)), reserve("a".repeat(64))])).flatMap(r => r.rows);
  assert.equal(results.filter(r => r.created).length, 1);
  const campaign = results[0].campaign_id;
  assert.equal(results[1].campaign_id, campaign);
  await assert.rejects(reserve("b".repeat(64)), { code: "23505" });
  const queue = email => db.query("INSERT INTO tottyn_mail.server_campaign_recipients(campaign_id,email) VALUES ($1,$2)", [campaign,email]);
  await assert.rejects(queue("b@example.invalid"), { code: "23514" });
  const to = "a@example.invalid";
  await queue(to);
  await assert.rejects(queue(to), { code: "23505" });
  const transport = nodemailer.createTransport();
  const receipt = await transport.sendMail({ to });
  assert.deepEqual(receipt.accepted, [to]);
  await db.query("UPDATE tottyn_mail.server_campaign_recipients SET status='accepted' WHERE email=$1", [to]);
  const accepted = await serverSnapshot(db);
  assert.equal(accepted.statuses.accepted, 1);
  assert.equal(accepted.statuses.delivered, 0);
  assert.equal(accepted.deliveryAuthorized, false);
  for (const [letter, status] of Object.entries({ e:"queued", f:"delivered", g:"bounced", h:"failed", i:"unsubscribed" })) {
    const email = letter + "@example.invalid";
    await queue(email);
    await db.query("UPDATE tottyn_mail.server_campaign_recipients SET status=$1 WHERE email=$2",[status,email]);
  }
  assert.deepEqual((await serverSnapshot(db)).statuses, { queued:1, accepted:1, delivered:1, bounced:1, failed:1, unsubscribed:1 });
  for (const email of ["g@example.invalid","i@example.invalid"]) {
    assert.equal((await db.query("SELECT tottyn_mail.server_recipient_eligibility($1) AS state",[email])).rows[0].state,"suppressed");
  }
});
