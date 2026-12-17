import assert from "node:assert/strict";
import { Resolver } from "node:dns/promises";
import { EventEmitter } from "node:events";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { readFile } from "node:fs/promises";
import test from "node:test";

process.env.DATABASE_URL = "postgres://localhost/test";
process.env.REDIS_URL = "rediss://localhost";
const { baseUrl, diagnoseServer } = await import("../src/services/server-diagnostics.ts");
delete process.env.SERVER_DIAGNOSTIC_BASE_URL;
delete process.env.SERVER_DIAGNOSTIC_TOKEN;
const spec = JSON.parse(await readFile(new URL("../docs/postfix-health.openapi.json", import.meta.url), "utf8"));

test("Server health and Postfix readiness use credential-free GET and reject private destinations", async t => {
  const base = spec.servers[0].url;
  let address = "8.8.8.8";
  t.mock.method(Resolver.prototype, "resolve4", async () => [address]);
  t.mock.method(Resolver.prototype, "resolve6", async () => []);
  let code;
  const calls = [];
  t.mock.method(https, "get", (url, options, callback) => {
    calls.push(url.href);
    assert.equal(options.headers, undefined);
    assert.equal(options.agent, false);
    const request = new EventEmitter();
    queueMicrotask(() => callback({ statusCode: code, destroy() {} }));
    return request;
  });
  syncBuiltinESMExports();
  try {
    assert.ok(spec.paths["/health"].get);
    for (const status of Object.keys(spec.paths["/test"].get.responses)) {
      code = Number(status);
      const result = await diagnoseServer(base + "/");
      assert.equal(result.readiness.code, code);
      assert.equal(result.readiness.ok, code === 204);
    }
    for (const url of ["http://example.invalid", "https://user:dummy@example.invalid",
      "https://127.0.0.1","https://host.internal","https://example.invalid:8080",base+"?token=dummy"]) {
      assert.equal(baseUrl(url),undefined);
    }
    address = "127.0.0.1";
    const count = calls.length;
    assert.equal((await diagnoseServer(base)).health.ok,false);
    assert.equal(calls.length,count);
    assert.deepEqual([...new Set(calls)].sort(),[base+"/health",base+"/test"]);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("diagnostics validate JSON, isolate credentials and report safe errors", async t => {
  const base = spec.servers[0].url;
  const token = "diagnostic-fixture";
  process.env.SERVER_DIAGNOSTIC_BASE_URL = base;
  process.env.SERVER_DIAGNOSTIC_TOKEN = token;
  let addresses = ["8.8.8.8"];
  t.mock.method(Resolver.prototype, "resolve4", async () => addresses);
  t.mock.method(Resolver.prototype, "resolve6", async () => []);
  let code = 200, body = '{"status":"ready","authenticated":true}';
  let calls = 0;
  t.mock.method(https, "get", (url, options, callback) => {
    calls++;
    const ready = url.pathname.endsWith("/test");
    const pinned = url.href === base + "/test";
    assert.equal(options.headers?.Authorization, pinned ? "Bearer " + token : undefined);
    options.lookup(url.hostname, {}, (_, ip) => assert.equal(ip, addresses[0]));
    const request = new EventEmitter();
    queueMicrotask(() => {
      if (ready && code === 0) return request.emit("error",Object.assign(new Error(token),{code:"ABORT_ERR"}));
      const response = Object.assign(new EventEmitter(), {
        statusCode: ready ? code : 200, headers: {"content-type":"application/json"}, destroy() {},
      });
      callback(response);
      response.emit("data", Buffer.from(ready ? body : '{"status":"healthy"}'));
      response.emit("end");
    });
    return request;
  });
  syncBuiltinESMExports();
  try {
    assert.equal((await diagnoseServer(base)).authentication, "authenticated");
    assert.equal((await diagnoseServer(base + "/other")).authentication, "unconfigured");
    for (body of ["{}", "null", "<html>", '{"status":"ready","authenticated":"yes"}',
      '{"status":"ready","deliveryAuthorized":true}', "x".repeat(4097)]) {
      const result = await diagnoseServer(base);
      assert.equal(result.readiness.ok, false);
      assert.match(result.error,/Invalid/);
    }
    code = 401;
    assert.equal((await diagnoseServer(base)).authentication, "failed");
    code = 0;
    const timeout = await diagnoseServer(base);
    assert.match(timeout.error,/timed out/);
    assert.ok(!JSON.stringify(timeout).includes(token));
    const before = calls;
    for (const ip of ["127.0.0.1","10.1.2.3","169.254.169.254","::1","::ffff:127.0.0.1","fc00::1"]) {
      addresses = ["8.8.8.8", ip];
      assert.equal((await diagnoseServer(base)).health.ok, false);
    }
    assert.equal(calls,before);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    delete process.env.SERVER_DIAGNOSTIC_BASE_URL;
    delete process.env.SERVER_DIAGNOSTIC_TOKEN;
  }
});
