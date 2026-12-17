import { changeServer } from "../services/server-audit.ts";
import type { Request, Response } from "express";
import { postgres } from "../services/connections.ts";

export function updateSendingSettings(table: "settings" | "server_settings") {
  return async (req: Request, res: Response) => {
    if (res.locals.role !== "Developer") {
      return res.status(403).json({ error: { message: "Developer access required." } });
    }
    const { dailyLimit, cooldownMin, cooldownMax } = req.body ?? {};
    const hasLimit = dailyLimit !== undefined;
    const hasRange = cooldownMin !== undefined || cooldownMax !== undefined;
    if (!hasLimit && !hasRange) {
      return res.status(422).json({ error: { message: "Provide a sending limit or cooldown range." } });
    }
    if (hasLimit && (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100000)) {
      return res.status(422).json({ error: {
        message: "Enter a whole number from 1 to 100,000.", fields: ["dailyLimit"],
      } });
    }
    if (hasRange) {
      const fields = ["cooldownMin", "cooldownMax"].filter((key) => {
        const value = req.body[key];
        return !Number.isInteger(value) || value < 30 || value > 90;
      });
      if (fields.length) {
        return res.status(422).json({ error: { message: "Enter a whole number from 30 to 90.", fields } });
      }
      if (cooldownMin > cooldownMax) {
        return res.status(422).json({ error: {
          message: "Maximum must be at least the minimum.", fields: ["cooldownMax"],
        } });
      }
    }
    const statement = `UPDATE tottyn_mail.${table} SET daily_limit=COALESCE($1,daily_limit),
        cooldown_min=COALESCE($2,cooldown_min), cooldown_max=COALESCE($3,cooldown_max)
       WHERE singleton`;
    const values = [dailyLimit, cooldownMin, cooldownMax];
    if (table === "server_settings") {
      try { await changeServer(res.locals.actorId, "settings", statement, values); }
      catch (error) {
        if (error instanceof Error && "code" in error && error.code === "23514") {
          return res.status(422).json({ error: {
            message: "The limit cannot be lower than today's usage plus reservations.", fields: ["dailyLimit"],
          } });
        }
        throw error;
      }
    } else await postgres.query(statement, values);
    return res.sendStatus(204);
  };
}
