import { randomUUID } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { once, EventEmitter } from "node:events";
import https from "node:https";
import { mock } from "node:test";
import { syncBuiltinESMExports } from "node:module";
import assert from "node:assert/strict";
import express from "express";

export async function checkBmailer(db) {
  process.env.DATABASE_URL = "postgres://localhost/test";
  process.env.REDIS_URL = "rediss://localhost";
  const { postgres } = await import("../src/services/connections.ts");
  const { mailboxesRouter } = await import("../src/routes/mailboxes.ts");
  const { syncOne } = await import("../src/services/bmailer-sync.ts");
  const { credentials, provider } =
    await import("../src/services/bmailer-client.ts");
  const actor = randomUUID();
  let role = "Developer";
  mock.method(postgres, "connect", () => db.connect());
  mock.method(postgres, "query", (sql, args) =>
    sql.includes("tottyn_auth.sessions")
      ? Promise.resolve({ rows: [{ role, id: actor }] })
      : db.query(sql, args),
  );
  mock.method(Resolver.prototype, "resolve4", async () => ["8.8.8.8"]);
  mock.method(Resolver.prototype, "resolve6", async () => []);
  const app = express().use(express.json()).use(mailboxesRouter);
  const http = app.listen(0, "127.0.0.1");
  await once(http, "listening");
  const call = (path, body, method = body ? "POST" : "GET") =>
    fetch("http://127.0.0.1:" + http.address().port + "/server" + path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + "1".repeat(64),
      },
      body: JSON.stringify(body),
    });
  const api = "https://test.example.invalid";
  const providerId = randomUUID();
  const created = "2026-12-19 10:00:00";
  let state = "accepted",
    code = 202,
    updated = "2026-12-19 10:00:30",
    submissions = 0,
    reads = 0;
  const respond = (cb, statusCode, value) => {
    const stream = Object.assign(new EventEmitter(), {
      statusCode,
      headers: { "content-type": "application/json" },
      destroy() {},
    });
    cb(stream);
    stream.emit("data", Buffer.from(JSON.stringify(value)));
    stream.emit("end");
  };
  let submit = randomUUID();
  const diagnostic = randomUUID();
  mock.method(https, "get", (url, opts, cb) => {
    assert.equal(url.origin, api);
    queueMicrotask(() => {
      if (url.pathname === "/health")
        return respond(cb, 200, { status: "healthy" });
      if (url.pathname === "/test")
        return respond(
          cb,
          opts.headers?.Authorization === "Bearer " + diagnostic ? 200 : 401,
          { status: "ready", authenticated: true },
        );
      assert.equal(url.pathname, "/messages/" + providerId);
      assert.equal(opts.headers.Authorization, "Bearer " + submit);
      reads++;
      const event = {
        event_type: state,
        created_at: updated,
        error_code: null,
      };
      respond(cb, 200, {
        id: providerId,
        status: state,
        created_at: created,
        updated_at: updated,
        events: [event, event],
      });
    });
    return new EventEmitter();
  });
  mock.method(https, "request", (url, opts, cb) => {
    assert.equal(url.href, api + "/send");
    assert.equal(opts.headers.Authorization, "Bearer " + submit);
    assert.ok(opts.headers["Idempotency-Key"]);
    const req = new EventEmitter();
    req.end = (body) => {
      submissions++;
      assert.equal(JSON.parse(body).to, "inbox@example.invalid");
      if (code === 0)
        return req.emit(
          "error",
          Object.assign(new Error(submit), { code: "ABORT_ERR" }),
        );
      respond(cb, code, {
        id: providerId,
        status: "queued",
        duplicate: code === 200,
      });
    };
    return req;
  });
  syncBuiltinESMExports();
  try {
    assert.equal((await call("", { name: "Fixture", api }, "PUT")).status, 204);
    const { id } = (await (await call("")).json()).find(
      (s) => s.name === "Fixture",
    );
    const prefix = "BMAILER_" + id.replaceAll("-", "").toUpperCase() + "_";
    const base = "/" + id,
      path = base + "/tests";
    const options = async () => (await call(path)).json();
    assert.match((await options()).blocked, /credentials/i);
    for (role of ["Admin", "Tester"]) {
      assert.equal((await call(path)).status, 403);
      assert.equal((await call(path, {})).status, 403);
    }
    role = "Developer";
    process.env[prefix + "BASE_URL"] = api;
    process.env[prefix + "SUBMISSION_TOKEN"] = submit;
    process.env[prefix + "DIAGNOSTIC_TOKEN"] = randomUUID();
    assert.equal((await call(base + "/test", {})).status, 502);
    process.env[prefix + "DIAGNOSTIC_TOKEN"] = diagnostic;
    assert.equal((await call(base + "/test", {})).status, 200);
    await db.query(
      "INSERT INTO tottyn_mail.server_domains VALUES($1,0,'example.invalid',NULL)",
      [id],
    );
    const identity = randomUUID(),
      scope = randomUUID();
    await db.query(
      "INSERT INTO tottyn_mail.server_identities VALUES($1,$2,0,'example.invalid','sender@example.invalid','Sample','fixture',3)",
      [identity, id],
    );
    await db.query(
      "INSERT INTO tottyn_mail.server_authorizations VALUES('inbox@example.invalid','test','fixture',now())",
    );
    await db.query(
      "INSERT INTO tottyn_mail.server_test_scopes(id,identity_id,recipient,approval_ref) VALUES($1,$2,'inbox@example.invalid','fixture')",
      [scope, identity],
    );
    assert.equal((await options()).scopes.length, 0);
    await db.query(
      "UPDATE tottyn_mail.server_domains SET verification_ref='fixture' WHERE server_id=$1",
      [id],
    );
    const campaign = randomUUID();
    await db.query(
      "INSERT INTO tottyn_mail.server_campaigns(id,submission_key,request_hash,identity_id) VALUES($1,gen_random_uuid(),repeat('a',64),$2)",
      [campaign, identity],
    );
    await db.query(
      "INSERT INTO tottyn_mail.server_campaign_recipients(campaign_id,email) VALUES($1,'inbox@example.invalid')",
      [campaign],
    );
    const transition = (phase) =>
      db.query("UPDATE tottyn_mail.server_campaigns SET phase=$2 WHERE id=$1", [
        campaign,
        phase,
      ]);
    await transition("ready");
    await assert.rejects(transition("running"), { code: "23514" });
    await transition("cancelled");
    await assert.rejects(transition("ready"), { code: "23514" });
    assert.equal(
      (
        await db.query(
          "SELECT status FROM tottyn_mail.server_campaign_recipients WHERE campaign_id=$1",
          [campaign],
        )
      ).rows[0].status,
      "cancelled",
    );
    const { fingerprint } = (await options()).scopes[0];
    const input = { scope, key: randomUUID(), fingerprint, confirmed: true };
    assert.equal(
      (await call(path, { ...input, confirmed: false })).status,
      422,
    );
    assert.equal(
      (await call(path, { ...input, scope: randomUUID() })).status,
      409,
    );
    submit = randomUUID();
    process.env[prefix + "SUBMISSION_TOKEN"] = submit;
    assert.equal((await call(path, input)).status, 409);
    assert.equal((await call(base + "/test", {})).status, 200);
    await db.query(
      "UPDATE tottyn_mail.server_authorizations SET revoked_at=now() WHERE email='inbox@example.invalid'",
    );
    assert.equal((await call(path, input)).status, 409);
    await db.query(
      "UPDATE tottyn_mail.server_authorizations SET revoked_at=NULL WHERE email='inbox@example.invalid'",
    );
    await db.query(
      "INSERT INTO tottyn_mail.server_suppressions(email,reason) VALUES('inbox@example.invalid','manual')",
    );
    assert.equal((await call(path, input)).status, 409);
    await db.query(
      "DELETE FROM tottyn_mail.server_suppressions WHERE email='inbox@example.invalid'",
    );
    const results = await Promise.all(
      Array.from({ length: 4 }, () => call(path, input)),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 202]);
    assert.equal(submissions, 1);
    assert.equal(
      (await call(path, { ...input, fingerprint: "1".repeat(64) })).status,
      409,
    );
    assert.equal(
      (await call(path, { ...input, key: randomUUID() })).status,
      409,
    );
    assert.equal((await options()).history[0].state, "queued");
    await db.query(
      "UPDATE tottyn_mail.server_attempts SET lease=gen_random_uuid(),next_check=now()+interval '1 minute'",
    );
    assert.equal(await syncOne(), false);
    await db.query(
      "UPDATE tottyn_mail.server_attempts SET next_check=now()-interval '1 second'",
    );
    await Promise.all([syncOne(), syncOne()]);
    assert.equal(reads, 1);
    const refresh = () => call(path + "/" + input.key + "/refresh", {});
    delete process.env[prefix + "SUBMISSION_TOKEN"];
    assert.equal((await refresh()).status, 204);
    assert.match((await options()).history[0].problem, /review/i);
    process.env[prefix + "SUBMISSION_TOKEN"] = submit;
    state = "processing";
    updated = "2026-12-19 10:00:01";
    assert.equal((await refresh()).status, 204);
    assert.equal((await options()).history[0].state, "accepted");
    state = "delivered";
    updated = "2026-12-19 10:00:31";
    assert.equal((await refresh()).status, 204);
    const [item] = (await options()).history;
    assert.equal(item.state, "delivered");
    assert.equal(item.events.length, 3);
    assert.equal(await syncOne(), false);
    const unlock = () =>
      db.query(
        "UPDATE tottyn_mail.server_apis SET next_test_at=NULL WHERE id=$1",
        [id],
      );
    code = 200;
    const scoped = (
      await db.query(
        "SELECT * FROM tottyn_mail.verified_tests WHERE scope_id=$1",
        [scope],
      )
    ).rows[0];
    assert.equal(
      (
        await provider(
          { id, api },
          {
            key: input.key,
            scope: scoped,
            fingerprint,
            stamp: credentials({ id, api }).stamp,
          },
        )
      ).duplicate,
      true,
    );
    code = 422;
    await unlock();
    assert.equal(
      (await call(path, { ...input, key: randomUUID() })).status,
      502,
    );
    await unlock();
    code = 0;
    const ambiguous = { ...input, key: randomUUID() };
    assert.equal((await call(path, ambiguous)).status, 502);
    assert.equal(
      (await (await call(path, ambiguous)).json()).state,
      "uncertain",
    );
    await unlock();
    assert.equal(
      (await call(path, { ...input, key: randomUUID() })).status,
      409,
    );
    assert.equal(submissions, 4);
    assert.deepEqual(
      (
        await db.query(
          "SELECT sent,reserved FROM tottyn_mail.server_daily_usage WHERE server_id=$1",
          [id],
        )
      ).rows,
      [{ sent: 1, reserved: 1 }],
    );
    assert.ok(!JSON.stringify(await options()).includes(submit));
    const other = randomUUID(),
      host = "https://other.example.invalid";
    const key = "BMAILER_" + other.replaceAll("-", "").toUpperCase() + "_";
    process.env[key + "BASE_URL"] = host;
    process.env[key + "SUBMISSION_TOKEN"] = randomUUID();
    process.env[key + "DIAGNOSTIC_TOKEN"] = randomUUID();
    assert.notEqual(credentials({ id: other, api: host }).submit, submit);
    assert.equal(credentials({ id: other, api }), undefined);
    await call("", { id, name: "New", api: host }, "PUT");
    assert.equal((await options()).scopes.length, 0);
    console.log(
      "BMailer Developer API, credential rotation, authorization, idempotency, accounting and reconciliation passed",
    );
  } finally {
    http.close();
    mock.restoreAll();
    syncBuiltinESMExports();
  }
}
