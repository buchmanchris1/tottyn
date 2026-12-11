import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { postgres } from "../services/connections.ts";
import { cleanText } from "../services/identity.ts";
import { sanitizeTemplateHtml } from "../services/template-html.ts";
import { session } from "./auth.ts";

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);
const categories = ["profiles", "templates", "sender-names", "subjects"];
const references = [["template","templates"],["senderName","sender-names"],["subject","subjects"]] as const;
const fieldKey = /^[A-Za-z_][A-Za-z0-9_]*$/;
const fieldTypes = ["Text","Long text","Email","Number","URL","Date"];

function definedFields(text: string, definitions: unknown) {
  if (!Array.isArray(definitions) || definitions.length > 60) return null;
  const keys = new Set<string>();
  const fields = [];
  for (const field of definitions) {
    if (!field || typeof field !== "object") return null;
    const key = cleanText(field.key, 80);
    const label = cleanText(field.label, 100);
    const { type, maxCharacters, required } = field;
    if (!fieldKey.test(key) || keys.has(key) || !label || !fieldTypes.includes(type) ||
        typeof maxCharacters !== "string" || (maxCharacters !== "" &&
        (!/^[1-9]\d*$/.test(maxCharacters) || !Number.isSafeInteger(Number(maxCharacters)))) ||
        typeof required !== "boolean") return null;
    keys.add(key);
    fields.push({ key, label, type, maxCharacters, required });
  }
  if ([...text.matchAll(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g)].some((match) => !keys.has(match[1]))) return null;
  return fields;
}

const fail = (res: Response, status: number, message: string) => res.status(status).json({ error: { message } });
export const mailProfilesRouter = Router();
mailProfilesRouter.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const active = await session(req);
  if (!active) return fail(res, 401, "Please log in.");
  if (active.role !== "Admin" && active.role !== "Tester") return fail(res, 403, "Administrator or tester access is required.");
  res.locals.role = active.role;
  next();
});

mailProfilesRouter.get("/", async (_req, res) => {
  const { rows: [data] } = await postgres.query(`SELECT
    ARRAY(SELECT jsonb_build_object('id',id,'name',name,'template',coalesce(template::text,''),
      'senderName',coalesce(sender_name::text,''),
      'subject',coalesce(subject::text,'')) FROM tottyn_mail.profiles ORDER BY name,id) AS profiles,
    ARRAY(SELECT jsonb_build_object('id',id,'name',name)||content
      FROM tottyn_mail.profile_options WHERE kind='templates' ORDER BY name,id) AS templates,
    ARRAY(SELECT jsonb_build_object('id',id,'name',name)
      FROM tottyn_mail.profile_options WHERE kind='sender-names' ORDER BY name,id) AS "sender-names",
    ARRAY(SELECT jsonb_build_object('id',id,'name',name)||content
      FROM tottyn_mail.profile_options WHERE kind='subjects' ORDER BY name,id) AS subjects`);
  return res.json(data);
});

mailProfilesRouter.put("/:category", async (req, res) => {
  if (res.locals.role !== "Admin") return fail(res, 403, "Only administrators can manage mail profiles.");
  const category = req.params.category;
  if (!categories.includes(category)) return fail(res, 404, "This category is read-only or unavailable.");
  const input = req.body;
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail(res, 400, "Invalid settings.");
  const { id } = input;
  if (id !== undefined && !isId(id)) return fail(res, 400, "Invalid entry.");
  const name = cleanText(input.name, 160);
  if (!name) return fail(res, 422, "Enter a name of 160 characters or fewer.");
  const keys = [id ?? randomUUID(), name];
  try {
    if (category === "profiles") {
      const values = [input.template, input.senderName, input.subject];
      if (values.some((value) => value !== "" && value !== null && value !== undefined && !isId(value))) {
        return fail(res, 422, "Choose saved profile options.");
      }
      const [template, senderName, subject] = values.map((value) => value || null);
      const guards = references.map(([, kind], index) => {
        const parameter = "$" + (index + 3);
        return `(${parameter}::uuid IS NULL OR EXISTS (SELECT 1 FROM tottyn_mail.profile_options
          WHERE id=${parameter} AND kind='${kind}'))`;
      }).join(" AND ");
      const result = await postgres.query(id
        ? `UPDATE tottyn_mail.profiles SET name=$2,template=$3,sender_name=$4,subject=$5
          WHERE id=$1 AND ${guards}`
        : `INSERT INTO tottyn_mail.profiles(id,name,template,sender_name,subject)
          SELECT $1,$2,$3,$4,$5 WHERE ${guards}`, [...keys,template,senderName,subject]);
      if (!result.rowCount) return fail(res, 409, "The profile or a selected option is no longer available.");
    } else {
      let content = {};
      if (category === "templates") {
        const body = cleanText(input.body, 40000);
        const fields = definedFields(body, input.fields);
        if (!body || !fields) return fail(res, 422, "Check the template content and field definitions.");
        const bodyHtml = input.bodyHtml === undefined ? undefined : sanitizeTemplateHtml(input.bodyHtml);
        if (bodyHtml === null) return fail(res, 422, "Check the formatted template content.");
        content = { body, fields, bodyHtml };
      }
      if (category === "subjects") {
        const subject = cleanText(input.subject, 78);
        if (!subject || /[\r\n]/.test(subject)) return fail(res, 422, "Enter a subject of 78 characters or fewer on one line.");
        const fields = definedFields(subject, input.fields ?? []);
        if (!fields) return fail(res, 422, "Check the subject field definitions and placeholders.");
        content = { subject, fields };
      }
      const result = await postgres.query(id
        ? "UPDATE tottyn_mail.profile_options SET name=$2,content=$4 WHERE id=$1 AND kind=$3"
        : "INSERT INTO tottyn_mail.profile_options(id,name,kind,content) VALUES ($1,$2,$3,$4)",
      [...keys,category,content]);
      if (!result.rowCount) return fail(res, 404, "This entry is no longer available.");
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23503") {
      return fail(res, 409, "A selected option is no longer available. Refresh and try again.");
    }
    throw error;
  }
  return res.sendStatus(204);
});

mailProfilesRouter.delete("/:category", async (req, res) => {
  if (res.locals.role !== "Admin") return fail(res, 403, "Only administrators can manage mail profiles.");
  const category = req.params.category;
  if (!categories.includes(category)) return fail(res, 404, "This category is read-only or unavailable.");
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every(isId)) {
    return fail(res, 422, "Select up to 100 saved entries.");
  }
  if (category === "profiles") {
    await postgres.query("DELETE FROM tottyn_mail.profiles WHERE id=ANY($1::uuid[])", [ids]);
  } else {
    await postgres.query("DELETE FROM tottyn_mail.profile_options WHERE id=ANY($1::uuid[]) AND kind=$2", [ids,category]);
  }
  return res.sendStatus(204);
});
