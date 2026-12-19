import { credentials, uuid } from "../services/bmailer-client.ts";
import {
  confirmed,
  submitTest,
  testOptions,
} from "../services/bmailer-tests.ts";
import { syncOne } from "../services/bmailer-sync.ts";
import { deliveryHold, serverChecks } from "../services/server-mail.ts";
import { updateSendingSettings } from "./sending-settings.ts";
import { randomUUID } from "node:crypto";
import { baseUrl, diagnoseServer } from "../services/server-diagnostics.ts";
import { changeServer } from "../services/server-audit.ts";
import { Router, type Response } from "express";
import { postgres } from "../services/connections.ts";

export const serverApis = Router();
const fail = (
  res: Response,
  status: number,
  message: string,
  fields?: string[],
) => res.status(status).json({ error: { message, fields } });
const validId = (id: unknown) => typeof id === "string" && uuid.test(id);

serverApis.use((_req, res, next) => {
  if (res.locals.role !== "Developer")
    return fail(res, 403, "Developer access required.");
  next();
});

serverApis.get("/", async (_req, res) => {
  const { rows } = await postgres.query(`SELECT a.id,a.name,a.api,a.revision,
      EXISTS(SELECT 1 FROM tottyn_mail.server_attempts m WHERE m.server_id=a.id AND m.revision=a.revision AND state='delivered') AS verified,
      a.health_code,a.readiness_code,
      a.health_ok,a.readiness_ok,a.authentication,a.diagnostic_error AS "diagnosticError",
      a.checked_at AS "checkedAt", c.daily_limit AS "dailyLimit", c.used AS "usedToday",
      c.reserved,c.remaining,c.updated_at AS "lastUsageUpdate",c.reset_timezone AS "resetTimezone",c.availability
    FROM tottyn_mail.server_apis a JOIN tottyn_mail.server_capacity c ON c.id=a.id
    ORDER BY a.name,a.id`);
  res.json(
    rows.map(
      ({
        api,
        verified,
        health_code,
        readiness_code,
        health_ok,
        readiness_ok,
        authentication,
        ...summary
      }) => ({
        ...summary,
        origin: URL.parse(api)?.origin ?? "Invalid endpoint",
        ...serverChecks(
          health_code,
          readiness_code,
          health_ok,
          readiness_ok,
          authentication,
        ),
        deliveryTest: verified ? "verified" : "unverified",
      }),
    ),
  );
});

serverApis.put("/", async (req, res) => {
  const { id, name, api } = req.body ?? {};
  if (id !== undefined && !validId(id))
    return fail(res, 400, "Invalid server.");
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 160 ||
    /[\p{Cc}]/u.test(name)
  )
    return fail(res, 422, "Enter a server name of 1–160 characters.", ["name"]);
  if (
    Object.keys(req.body ?? {}).some(
      (key) => !["id", "name", "api"].includes(key),
    )
  )
    return fail(res, 422, "Only public server details are supported.");
  if (id && (api === undefined || api === "")) {
    const result = await changeServer(
      res.locals.actorId,
      "rename",
      "UPDATE tottyn_mail.server_apis SET name=$2 WHERE id=$1",
      [id, name.trim()],
    );
    if (!result.rowCount) return fail(res, 404, "Server no longer exists.");
    return res.sendStatus(204);
  }
  const url = baseUrl(api);
  if (!url)
    return fail(
      res,
      422,
      "Enter a public HTTPS base URL without credentials, query or fragment.",
      ["api"],
    );
  try {
    const result = await changeServer(
      res.locals.actorId,
      id ? "replace" : "create",
      id
        ? "UPDATE tottyn_mail.server_apis SET name=$2,api=$3,checked_credentials=NULL,health_code=NULL,readiness_code=NULL,health_ok=NULL,readiness_ok=NULL,authentication='untested',diagnostic_error=NULL,checked_at=NULL,status=NULL,message=NULL,revision=revision+1 WHERE id=$1"
        : "INSERT INTO tottyn_mail.server_apis(id,name,api) VALUES ($1,$2,$3)",
      [id ?? randomUUID(), name.trim(), url],
    );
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
  const result = await changeServer(
    res.locals.actorId,
    "delete",
    "DELETE FROM tottyn_mail.server_apis WHERE id=$1",
    [req.params.id],
  ).catch((error) => {
    if (error.code === "23503") return null;
    throw error;
  });
  if (!result)
    return fail(
      res,
      409,
      "This server has recorded usage and cannot be removed.",
    );
  if (!result.rowCount) return fail(res, 404, "Server no longer exists.");
  res.sendStatus(204);
});

serverApis.post("/:id/test", async (req, res) => {
  const { id } = req.params;
  if (!validId(id)) return fail(res, 400, "Invalid server.");
  const kind = req.body?.kind ?? "diagnostics";
  if (kind === "delivery") return fail(res, 409, deliveryHold);
  if (
    kind !== "diagnostics" ||
    Object.keys(req.body ?? {}).some((key) => key !== "kind")
  )
    return fail(res, 422, "Only read-only diagnostics are available.");
  const {
    rows: [server],
  } = await postgres.query(
    "SELECT id,api,revision,checked_at::text AS previous FROM tottyn_mail.server_apis WHERE id=$1",
    [id],
  );
  if (!server) return fail(res, 404, "Server no longer exists.");
  const auth = credentials(server);
  const { health, readiness, authentication, error } = await diagnoseServer(
    server.api,
    auth?.diagnostic,
  );
  const result = await postgres.query(
    `UPDATE tottyn_mail.server_apis SET health_code=$3,
    readiness_code=$4,health_ok=$5,readiness_ok=$6,authentication=$7,diagnostic_error=$8,
    checked_at=now(),checked_credentials=$9,status=NULL,message=NULL
    WHERE id=$1 AND revision=$2 AND checked_at IS NOT DISTINCT FROM $10::timestamptz RETURNING checked_at AS "checkedAt"`,
    [
      id,
      server.revision,
      health.code,
      readiness.code,
      health.ok,
      readiness.ok,
      authentication,
      error,
      auth?.stamp,
      server.previous,
    ],
  );
  if (!result.rowCount)
    return fail(res, 409, "Server changed during the test. Try again.");
  if (error) return fail(res, 502, error);
  res.json({
    ...serverChecks(
      health.code,
      readiness.code,
      health.ok,
      readiness.ok,
      authentication,
    ),
    checkedAt: result.rows[0].checkedAt,
  });
});

serverApis.get("/settings", async (_req, res) => {
  const {
    rows: [settings],
  } = await postgres.query(`SELECT daily_limit AS "dailyLimit",
    cooldown_min AS "cooldownMin", cooldown_max AS "cooldownMax",
    ARRAY(SELECT jsonb_build_object('action',action,'changedAt',changed_at,'actorId',actor_id,
      'serverId',server_id,'settings',settings) FROM tottyn_mail.server_config_audit ORDER BY id DESC LIMIT 20) AS audit
    FROM tottyn_mail.server_settings WHERE singleton`);
  res.json(settings);
});

serverApis.patch("/settings", updateSendingSettings("server_settings"));

serverApis.get("/:id/tests", async (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, "Invalid server.");
  const data = await testOptions(req.params.id);
  if (!data) return fail(res, 404, "Server unavailable.");
  res.json(data);
});
serverApis.post("/:id/tests", async (req, res) => {
  if (!validId(req.params.id) || !confirmed(req.body))
    return fail(res, 422, "Confirm the exact authorized test.");
  const result = await submitTest(req.params.id, res.locals.actorId, req.body);
  res.status(result.status).json(result.body);
});
serverApis.post("/:id/tests/:attempt/refresh", async (req, res) => {
  if (!validId(req.params.id) || !validId(req.params.attempt))
    return fail(res, 400, "Invalid test.");
  if (!(await syncOne(req.params.id, req.params.attempt)))
    return fail(res, 409, "No pending status available for refresh.");
  res.sendStatus(204);
});
