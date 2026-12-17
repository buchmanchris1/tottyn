import { randomUUID } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { get } from "node:https";
import { Router, type Response } from "express";
import ipaddr from "ipaddr.js";
import { postgres } from "../services/connections.ts";

export const serverApis = Router();
const fail = (res: Response, status: number, message: string, fields?: string[]) =>
  res.status(status).json({ error: { message, fields } });
const validId = (id: unknown) => typeof id === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);

function baseUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048 || /[?#\\\s]/.test(value.trim())) return;
  const url = URL.parse(value.trim());
  if (!url || url.protocol !== "https:" || url.username || url.password ||
      !url.hostname.includes(".") || url.hostname.endsWith(".localhost")) return;
  return url.href.replace(/\/+$/, "");
}

export async function testServer(api: string) {
  const base = baseUrl(api);
  if (!base) throw new Error("Invalid API");
  const url = new URL(base + "/test");
  // Connect only to a checked public address. Keep the original hostname for TLS.
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  const answers = await Promise.allSettled([resolver.resolve4(url.hostname), resolver.resolve6(url.hostname)]);
  const address = answers.flatMap(result => result.status === "fulfilled" ? result.value : [])
    .find(ip => ipaddr.process(ip).range() === "unicast");
  if (!address) throw new Error("No public address");
  return new Promise<number>((resolve, reject) => {
    const request = get(url, {
      agent: false, family: address.includes(":") ? 6 : 4,
      lookup: (_host, _options, callback) => callback(null, address, address.includes(":") ? 6 : 4),
      signal: AbortSignal.timeout(6000),
    }, response => {
      resolve(response.statusCode ?? 0);
      response.destroy();
    });
    request.on("error", reject);
  });
}

serverApis.use((_req, res, next) => {
  if (res.locals.role !== "Developer") return fail(res, 403, "Developer access required.");
  next();
});

serverApis.get("/", async (_req, res) => {
  const { rows } = await postgres.query("SELECT id,name,api,status,message FROM tottyn_mail.server_apis ORDER BY name,id");
  res.json(rows);
});

serverApis.put("/", async (req, res) => {
  const { id, name, api } = req.body ?? {};
  if (id !== undefined && !validId(id)) return fail(res, 400, "Invalid server.");
  if (typeof name !== "string" || !name.trim() || name.length > 160 || /[\p{Cc}]/u.test(name))
    return fail(res, 422, "Enter a server name of 1–160 characters.", ["name"]);
  const url = baseUrl(api);
  if (!url) return fail(res, 422, "Enter a public HTTPS base URL without credentials, query or fragment.", ["api"]);
  try {
    const result = await postgres.query(id
      ? "UPDATE tottyn_mail.server_apis SET name=$2,api=$3,status=NULL,message=NULL,revision=revision+1 WHERE id=$1"
      : "INSERT INTO tottyn_mail.server_apis(id,name,api) VALUES ($1,$2,$3)", [id ?? randomUUID(), name.trim(), url]);
    if (!result.rowCount) return fail(res, 404, "Server no longer exists.");
    res.sendStatus(204);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23505")
      return fail(res, 409, "This API is already saved.", ["api"]);
    throw error;
  }
});

serverApis.delete("/:id", async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, "Invalid server.");
  const result = await postgres.query("DELETE FROM tottyn_mail.server_apis WHERE id=$1", [req.params.id]);
  if (!result.rowCount) return fail(res, 404, "Server no longer exists.");
  res.sendStatus(204);
});

serverApis.post("/:id/test", async (req, res) => {
  const { id } = req.params;
  if (!validId(id)) return fail(res, 400, "Invalid server.");
  const { rows: [server] } = await postgres.query("SELECT api,revision FROM tottyn_mail.server_apis WHERE id=$1", [id]);
  if (!server) return fail(res, 404, "Server no longer exists.");
  const code = await testServer(server.api).catch(() => 0);
  const passed = code >= 200 && code < 300;
  const message = passed ? null : code ? `GET /test returned HTTP ${code}.` : "Could not reach /test. Check public DNS, HTTPS and server availability.";
  const result = await postgres.query("UPDATE tottyn_mail.server_apis SET status=$3,message=$4,revision=revision+1 WHERE id=$1 AND revision=$2",
    [id, server.revision, passed ? "passed" : "failed", message]);
  if (!result.rowCount) return fail(res, 409, "Server changed during the test. Try again.");
  if (message) return fail(res, 502, message);
  res.sendStatus(204);
});

serverApis.get("/settings", async (_req, res) => {
  const { rows: [settings] } = await postgres.query(`SELECT daily_limit AS "dailyLimit",
    cooldown_min AS "cooldownMin", cooldown_max AS "cooldownMax"
    FROM tottyn_mail.server_settings WHERE singleton`);
  res.json(settings);
});

serverApis.patch("/settings", async (req, res) => {
  const { dailyLimit, cooldownMin, cooldownMax } = req.body ?? {};
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100000)
    return fail(res, 422, "Enter a daily limit from 1 to 100,000.", ["dailyLimit"]);
  if (![cooldownMin, cooldownMax].every(n => Number.isInteger(n) && n >= 30 && n <= 90) || cooldownMin > cooldownMax)
    return fail(res, 422, "Choose an ordered range between 30 and 90 seconds.", ["cooldownMin", "cooldownMax"]);
  await postgres.query("UPDATE tottyn_mail.server_settings SET daily_limit=$1,cooldown_min=$2,cooldown_max=$3 WHERE singleton",
    [dailyLimit, cooldownMin, cooldownMax]);
  res.sendStatus(204);
});
