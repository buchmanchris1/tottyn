import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Resolver } from "node:dns/promises";
import https from "node:https";
import { EventEmitter } from "node:events";
import { syncBuiltinESMExports } from "node:module";
import {
  advance,
  credentials,
  provider,
  testPayload,
} from "../src/services/bmailer-client.ts";

test("Message payload is fixed, with no arbitrary HTML or recipient list", () => {
  const scope = {
    sender_name: "Example",
    sender: "sender@example.invalid",
    recipient: "receiver@example.invalid",
  };
  const payload = testPayload(scope);
  assert.deepEqual(JSON.parse(payload.body), {
    fromName: "Example",
    fromEmail: scope.sender,
    to: scope.recipient,
    subject: "Example integration test",
    html: "<h2>Example</h2><p>Authorized integration test.</p>",
  });
  assert.equal(testPayload({ ...scope, sender_name: "<script>" }), undefined);
  assert.equal(
    testPayload({
      ...scope,
      recipient: scope.recipient + ",x@example.invalid",
    }),
    undefined,
  );
  assert.equal(testPayload(scope).fingerprint, payload.fingerprint);
  assert.notEqual(
    testPayload({ ...scope, sender_name: "Another" }).fingerprint,
    payload.fingerprint,
  );
  assert.equal(advance("processing", "queued"), "processing");
  assert.equal(advance("delivered", "failed"), "delivered");
});

test("Provider history rejects mismatched, private, oversized and malformed responses", async (t) => {
  const server = { id: randomUUID(), api: "https://status.example.invalid" };
  const prefix = "BMAILER_" + server.id.replaceAll("-", "").toUpperCase() + "_";
  const token = randomUUID(),
    id = randomUUID();
  process.env[prefix + "BASE_URL"] = server.api;
  process.env[prefix + "SUBMISSION_TOKEN"] = token;
  assert.equal(credentials(server).diagnostic, undefined);
  let addresses = ["8.8.8.8"],
    code = 200,
    calls = 0;
  let body;
  const date = "2026-12-19 10:00:00";
  const valid = {
    id,
    status: "processing",
    created_at: date,
    updated_at: date,
    events: [{ event_type: "queued", created_at: date, error_code: null }],
  };
  t.mock.method(Resolver.prototype, "resolve4", async () => addresses);
  t.mock.method(Resolver.prototype, "resolve6", async () => []);
  t.mock.method(https, "get", (url, options, callback) => {
    calls++;
    assert.equal(url.href, server.api + "/messages/" + id);
    assert.equal(options.headers.Authorization, "Bearer " + token);
    assert.equal(options.rejectUnauthorized, true);
    queueMicrotask(() => {
      const response = Object.assign(new EventEmitter(), {
        statusCode: code,
        headers: { "content-type": "application/json" },
        destroy() {},
      });
      callback(response);
      response.emit("data", Buffer.from(JSON.stringify(body)));
      response.emit("end");
    });
    return new EventEmitter();
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    delete process.env[prefix + "BASE_URL"];
    delete process.env[prefix + "SUBMISSION_TOKEN"];
  });
  body = valid;
  assert.equal((await provider(server, { id })).status, "processing");
  for (const bad of [
    { id: randomUUID() },
    { status: "opened" },
    { created_at: "bad" },
    { events: [{}] },
    { data: "x".repeat(65536) },
  ]) {
    body = { ...valid, ...bad };
    assert.ok((await provider(server, { id })).problem);
  }
  for (code of [302, 401, 503]) {
    body = { ...valid, detail: token };
    const failure = await provider(server, { id });
    assert.ok(failure.problem);
    assert.ok(!JSON.stringify(failure).includes(token));
  }
  const before = calls;
  addresses.push("169.254.169.254");
  assert.ok((await provider(server, { id })).problem);
  assert.equal(calls, before);
});
