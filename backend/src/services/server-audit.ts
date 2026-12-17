import { postgres } from "./connections.ts";

// The mutation and audit insert either both commit or both roll back.
export function changeServer(actor: string, action: string, statement: string, params: unknown[]) {
  const settings = action === "settings";
  const returning = settings
    ? "NULL::uuid AS server_id, jsonb_build_object('dailyLimit',daily_limit,'cooldownMin',cooldown_min,'cooldownMax',cooldown_max) AS settings"
    : "id AS server_id, NULL::jsonb AS settings";
  return postgres.query(
    `WITH change AS (${statement} RETURNING ${returning})
    INSERT INTO tottyn_mail.server_config_audit(actor_id,action,server_id,settings)
    SELECT $${params.length + 1},$${params.length + 2},server_id,settings FROM change RETURNING id`,
    [...params, actor, action],
  );
}
