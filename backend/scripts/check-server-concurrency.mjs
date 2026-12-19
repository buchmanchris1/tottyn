// Linux/macOS integration check. Always create a new, Unix-socket-only cluster.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { nextMailLead, removeLeadRecipient } from "../src/services/mail-leads.ts";
import { serverSnapshot } from "../src/services/server-mail.ts";

const root = fs.mkdtempSync(join(tmpdir(), "tottyn-pg-"));
const cluster = join(root, "data");
const db = new pg.Pool({ host: root, port: 5432, user: "fixture", database: "postgres", ssl: false });
let started = false;
try {
  execFileSync("initdb", ["-D", cluster, "--no-locale", "-E", "UTF8", "-A", "trust", "-U", "fixture"]);
  fs.appendFileSync(
    join(cluster, "postgresql.conf"),
    "\nlisten_addresses = ''\nunix_socket_directories = '" + root.replaceAll("'", "''") + "'\n",
  );
  execFileSync("pg_ctl", ["-D", cluster, "-l", join(root, "postgres.log"), "-w", "start"]);
  started = true;
  for (let i = 0; i < 2; i++) {
    for (const file of [
      "auth",
      "scraper",
      "notifications",
      "mobile-push",
      "mailboxes",
      "server-apis",
      "mail-profiles",
      "bulk-mailing",
      "dashboard",
    ]) {
      await db.query(fs.readFileSync("src/db/" + file + ".sql", "utf8"));
    }
  }
  console.log("double schema passed");
  const rollback=fs.readFileSync("src/db/rollback-server-tests.sql","utf8");
  await db.query(rollback);
  await db.query(rollback);
  await db.query(fs.readFileSync("src/db/server-apis.sql","utf8"));
  console.log("empty rollback and reapply passed");
  const sid = randomUUID();
  await db.query(
    "INSERT INTO tottyn_mail.server_apis(id,name,api) VALUES ($1,'Demo','https://example.invalid/api')",
    [sid],
  );
  await db.query(
    "INSERT INTO tottyn_mail.server_daily_usage(server_id,usage_day,sent) VALUES ($1,current_date,10)",
    [sid],
  );
  const updates = await Promise.allSettled([
    db.query("UPDATE tottyn_mail.server_daily_usage SET reserved=500"),
    db.query("UPDATE tottyn_mail.server_settings SET daily_limit=50"),
  ]);
  assert.equal(updates.filter((r) => r.status === "rejected" && r.reason.code === "23514").length, 1);
  const {
    rows: [c],
  } = await db.query("SELECT * FROM tottyn_mail.server_capacity");
  assert.equal(c.used + c.reserved + c.remaining, c.daily_limit);
  const key = randomUUID();
  const reservations = await Promise.all(
    Array.from({ length: 6 }, () =>
      db.query("SELECT * FROM tottyn_mail.reserve_server_campaign($1,$2,$3)", [
        randomUUID(),
        key,
        "a".repeat(64),
      ]),
    ),
  );
  assert.equal(reservations.filter((r) => r.rows[0].created).length, 1);
  assert.equal(new Set(reservations.map((r) => r.rows[0].campaign_id)).size, 1);
  console.log("concurrent quota + idempotency passed");
  const insert = async (emails) =>
    db.query(
      "INSERT INTO tottyn_scraper.leads(serial_number,details) VALUES ('SIM-1001',$1) ON CONFLICT (serial_number) DO UPDATE SET details=excluded.details,added_at=now()",
      [JSON.stringify({ correspondentEmails: emails, source: "excel_upload" })],
    );
  await insert(["one@example.invalid", "two@example.invalid"]);

  const old = await nextMailLead(db);
  const writer = await db.connect(),
    reader = await db.connect();
  try {
    await writer.query("BEGIN");
    await writer.query("UPDATE tottyn_scraper.leads SET added_at=clock_timestamp()");
    await reader.query("BEGIN");
    const blocked = removeLeadRecipient(reader, old.fields.serialNumber, old.recipient, old.version);
    await writer.query("COMMIT");
    assert.equal(await blocked, false);
    await reader.query("ROLLBACK");
  } finally {
    writer.release(true);
    reader.release(true);
  }
  assert.equal((await nextMailLead(db)).recipient, "one@example.invalid");
  await db.query(
    "INSERT INTO tottyn_mail.server_suppressions(email,reason) VALUES ('one@example.invalid','unsubscribed')",
  );
  await db.query("DELETE FROM tottyn_scraper.leads");
  await insert(["one@example.invalid", "two@example.invalid"]);
  assert.equal(await removeLeadRecipient(db, old.fields.serialNumber, old.recipient, old.version), false);

  assert.deepEqual((await serverSnapshot(db)).pool, {
    leads: 1,
    uniqueAddresses: 2,
    suppressed: 1,
    unauthorized: 1,
    recipients: 0,
  });
  console.log("lead concurrency, re-import and suppression passed");
  const { checkBmailer } = await import("./check-bmailer.mjs");
  await checkBmailer(db);
  const client = await db.connect();
  try {
    await assert.rejects(client.query(rollback),/Retain populated/);
    await client.query("ROLLBACK");
  } finally { client.release(); }
} finally {
  await db.end();
  if (started) execFileSync("pg_ctl", ["-D", cluster, "-w", "stop"]);
  fs.rmSync(root, { recursive: true, force: true });
}
