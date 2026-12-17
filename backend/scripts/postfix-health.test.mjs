import assert from "node:assert/strict";
import { Resolver } from "node:dns/promises";
import { EventEmitter } from "node:events";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { readFile } from "node:fs/promises";
import test from "node:test";

process.env.DATABASE_URL = "postgres://localhost/test";
process.env.REDIS_URL = "rediss://localhost";
const { testServer } = await import("../src/routes/server-apis.ts");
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
    for (const status of Object.keys(spec.paths["/test"].get.responses)) {
      code = Number(status);
      assert.equal(await testServer(base + "/"), code);
    }
    assert.ok(spec.paths["/health"].get);
    assert.equal(await testServer(base, "health"), code);
    await assert.rejects(testServer("http://example.invalid"));
    await assert.rejects(testServer("https://user:dummy@example.invalid"));
    await assert.rejects(testServer(base + "?token=dummy"));
    address = "127.0.0.1";
    await assert.rejects(testServer(base));
    assert.deepEqual(calls, [base + "/test", base + "/test", base + "/health"]);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});
