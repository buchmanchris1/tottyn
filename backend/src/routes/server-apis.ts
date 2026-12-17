import { deliveryHold, serverChecks } from "../services/server-mail.ts";
import { updateSendingSettings } from "./sending-settings.ts";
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

export async function testServer(api: string, probe: "health" | "test" = "test") {
  const base = baseUrl(api);
  if (!base) throw new Error("Invalid API");
  const url = new URL(base + "/" + probe);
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
  const { rows } = await postgres.query(`SELECT a.id,a.name,a.api,a.health_code,a.readiness_code,
      a.checked_at AS "checkedAt", s.daily_limit AS "dailyLimit", coalesce(u.sent,0) AS "usedToday"
    FROM tottyn_mail.server_apis a CROSS JOIN tottyn_mail.server_settings s
    LEFT JOIN tottyn_mail.server_daily_usage u ON u.server_id=a.id AND u.usage_day=current_date
    ORDER BY a.name,a.id`);
  res.json(rows.map(({ id, name, api, health_code, readiness_code, checkedAt, dailyLimit, usedToday }) => ({
    id, name, origin: URL.parse(api)?.origin ?? "Invalid endpoint", checkedAt, dailyLimit, usedToday,
    ...serverChecks(health_code, readiness_code),
  })));
});

serverApis.put("/", async (req, res) => {
  const { id, name, api } = req.body ?? {};
  if (id !== undefined && !validId(id)) return fail(res, 400, "Invalid server.");
  if (typeof name !== "string" || !name.trim() || name.length > 160 || /[\p{Cc}]/u.test(name))
    return fail(res, 422, "Enter a server name of 1–160 characters.", ["name"]);
  if (Object.keys(req.body ?? {}).some(key => !["id", "name", "api"].includes(key)))
    return fail(res, 422, "Only public server details are supported.");
  if (id && (api === undefined || api === "")) {
    const result = await postgres.query("UPDATE tottyn_mail.server_apis SET name=$2 WHERE id=$1", [id, name.trim()]);
    if (!result.rowCount) return fail(res, 404, "Server no longer exists.");
    return res.sendStatus(204);
  }
  const url = baseUrl(api);
  if (!url) return fail(res, 422, "Enter a public HTTPS base URL without credentials, query or fragment.", ["api"]);
  try {
    const result = await postgres.query(id
      ? "UPDATE tottyn_mail.server_apis SET name=$2,api=$3,health_code=NULL,readiness_code=NULL,checked_at=NULL,status=NULL,message=NULL,revision=revision+1 WHERE id=$1"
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
  const kind = req.body?.kind ?? "diagnostics";
  if (kind === "delivery") return fail(res, 409, deliveryHold);
  if (kind !== "diagnostics" || Object.keys(req.body ?? {}).some(key => key !== "kind"))
    return fail(res, 422, "Only read-only diagnostics are available.");
  const { rows: [server] } = await postgres.query("SELECT api,revision FROM tottyn_mail.server_apis WHERE id=$1", [id]);
  if (!server) return fail(res, 404, "Server no longer exists.");
  const [health, readiness] = await Promise.all([
    testServer(server.api, "health").catch(() => 0),
    testServer(server.api).catch(() => 0),
  ]);
  const result = await postgres.query(`UPDATE tottyn_mail.server_apis SET health_code=$3,
    readiness_code=$4,checked_at=now(),revision=revision+1,status=NULL,message=NULL
    WHERE id=$1 AND revision=$2`, [id, server.revision, health, readiness]);
  if (!result.rowCount) return fail(res, 409, "Server changed during the test. Try again.");
  if (health !== 204 || readiness !== 204)
    return fail(res, 502, "Server diagnostics incomplete. Check health and readiness separately.");
  res.json(serverChecks(health, readiness));
});

serverApis.get("/settings", async (_req, res) => {
  const { rows: [settings] } = await postgres.query(`SELECT daily_limit AS "dailyLimit",
    cooldown_min AS "cooldownMin", cooldown_max AS "cooldownMax"
    FROM tottyn_mail.server_settings WHERE singleton`);
  res.json(settings);
});

serverApis.patch("/settings", updateSendingSettings("server_settings"));
