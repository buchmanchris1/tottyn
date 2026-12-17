import { deliveryHold, serverChecks } from "../services/server-mail.ts";
import { updateSendingSettings } from "./sending-settings.ts";
import { randomUUID } from "node:crypto";
import { baseUrl, diagnoseServer } from "../services/server-diagnostics.ts";
import { changeServer } from "../services/server-audit.ts";
import { Router, type Response } from "express";
import { postgres } from "../services/connections.ts";

export const serverApis = Router();
const fail = (res: Response, status: number, message: string, fields?: string[]) =>
  res.status(status).json({ error: { message, fields } });
const validId = (id: unknown) => typeof id === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);

serverApis.use((_req, res, next) => {
  if (res.locals.role !== "Developer") return fail(res, 403, "Developer access required.");
  next();
});

serverApis.get("/", async (_req, res) => {
  const { rows } = await postgres.query(`SELECT a.id,a.name,a.api,a.health_code,a.readiness_code,
      a.health_ok,a.readiness_ok,a.authentication,a.diagnostic_error AS "diagnosticError",
      a.checked_at AS "checkedAt", c.daily_limit AS "dailyLimit", c.used AS "usedToday",
      c.reserved,c.remaining,c.updated_at AS "lastUsageUpdate",c.reset_timezone AS "resetTimezone",c.availability
    FROM tottyn_mail.server_apis a JOIN tottyn_mail.server_capacity c ON c.id=a.id
    ORDER BY a.name,a.id`);
  res.json(rows.map(({ api, health_code, readiness_code, health_ok, readiness_ok, authentication, ...summary }) => ({
    ...summary, origin: URL.parse(api)?.origin ?? "Invalid endpoint",
    ...serverChecks(health_code, readiness_code, health_ok, readiness_ok, authentication),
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
    const result = await changeServer(res.locals.actorId, "rename", "UPDATE tottyn_mail.server_apis SET name=$2 WHERE id=$1", [id, name.trim()]);
    if (!result.rowCount) return fail(res, 404, "Server no longer exists.");
    return res.sendStatus(204);
  }
  const url = baseUrl(api);
  if (!url) return fail(res, 422, "Enter a public HTTPS base URL without credentials, query or fragment.", ["api"]);
  try {
    const result = await changeServer(res.locals.actorId, id ? "replace" : "create", id
      ? "UPDATE tottyn_mail.server_apis SET name=$2,api=$3,health_code=NULL,readiness_code=NULL,health_ok=NULL,readiness_ok=NULL,authentication='untested',diagnostic_error=NULL,checked_at=NULL,status=NULL,message=NULL,revision=revision+1 WHERE id=$1"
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
  const result = await changeServer(res.locals.actorId, "delete", "DELETE FROM tottyn_mail.server_apis WHERE id=$1", [req.params.id])
    .catch(error => { if (error.code === "23503") return null; throw error; });
  if (!result) return fail(res, 409, "This server has recorded usage and cannot be removed.");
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
  const { health, readiness, authentication, error } = await diagnoseServer(server.api);
  const result = await postgres.query(`UPDATE tottyn_mail.server_apis SET health_code=$3,
    readiness_code=$4,health_ok=$5,readiness_ok=$6,authentication=$7,diagnostic_error=$8,
    checked_at=now(),revision=revision+1,status=NULL,message=NULL
    WHERE id=$1 AND revision=$2 RETURNING checked_at AS "checkedAt"`,
    [id, server.revision, health.code, readiness.code, health.ok, readiness.ok, authentication, error]);
  if (!result.rowCount) return fail(res, 409, "Server changed during the test. Try again.");
  if (error) return fail(res, 502, error);
  res.json({ ...serverChecks(health.code, readiness.code, health.ok, readiness.ok, authentication),
    checkedAt: result.rows[0].checkedAt });
});

serverApis.get("/settings", async (_req, res) => {
  const { rows: [settings] } = await postgres.query(`SELECT daily_limit AS "dailyLimit",
    cooldown_min AS "cooldownMin", cooldown_max AS "cooldownMax",
    ARRAY(SELECT jsonb_build_object('action',action,'changedAt',changed_at,'actorId',actor_id,
      'serverId',server_id,'settings',settings) FROM tottyn_mail.server_config_audit ORDER BY id DESC LIMIT 20) AS audit
    FROM tottyn_mail.server_settings WHERE singleton`);
  res.json(settings);
});

serverApis.patch("/settings", updateSendingSettings("server_settings"));
