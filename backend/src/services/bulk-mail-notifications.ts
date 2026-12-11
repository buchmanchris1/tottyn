import type { PoolClient } from "pg";
import type { NotificationMetric } from "../utils/notification-metrics.ts";

export async function notifyBulkMail(
  client: PoolClient, runId: string, event: string, title: string,
  kind: "info" | "success" | "warning", metrics: NotificationMetric[],
) {
  await client.query(
    `INSERT INTO tottyn_notifications.items(event_key,kind,title,message,href,metrics)
     VALUES($1,$2,$3,'','/bmailers/mailbox',$4) ON CONFLICT(event_key) DO NOTHING`,
    [`bmailer:${runId}:${event}`, kind, title, JSON.stringify(metrics)],
  );
}

export async function bulkRecipientCounts(client: PoolClient, runId: string) {
  const { rows: [counts] } = await client.query<{
    sent: number; review: number; cancelled: number; queued: number; sending: number;
  }>(`SELECT count(*) FILTER (WHERE status='sent')::int AS sent,
    count(*) FILTER (WHERE status='review')::int AS review,
    count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
    count(*) FILTER (WHERE status='queued')::int AS queued,
    count(*) FILTER (WHERE status='sending')::int AS sending
    FROM tottyn_mail.bulk_recipients WHERE run_id=$1`, [runId]);
  return counts;
}

export async function notifyBulkProgress(client: PoolClient, runId: string) {
  const { rows: [run] } = await client.query<{ target: number; halfway_notified: boolean; status: string }>(
    "SELECT target, halfway_notified, status FROM tottyn_mail.bulk_runs WHERE id=$1 FOR UPDATE",
    [runId],
  );
  if (!run || run.status === "cancelled" || run.status === "completed") return;

  const { sent, review, cancelled, queued, sending } = await bulkRecipientCounts(client, runId);
  const processed = sent + review + cancelled;
  const remaining = queued + sending;
  if (!run.halfway_notified && processed >= Math.ceil(run.target / 2)) {
    await client.query("UPDATE tottyn_mail.bulk_runs SET halfway_notified=true,updated_at=now() WHERE id=$1", [runId]);
    await notifyBulkMail(client, runId, "halfway", "Campaign reached 50%", "info", [
      ["Processed", `${processed} / ${run.target}`], ["Sent", sent], ["Needs review", review], ["Remaining", remaining],
    ]);
  }
  if (remaining > 0) return;

  const { rows: [{ seconds }] } = await client.query<{ seconds: number }>(
    `UPDATE tottyn_mail.bulk_runs SET status='completed',finished_at=clock_timestamp(),updated_at=now()
     WHERE id=$1 RETURNING floor(GREATEST(0, extract(epoch FROM finished_at-started_at)))::int AS seconds`,
    [runId],
  );
  const duration = seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`;
  await notifyBulkMail(client, runId, "completed", "Campaign completed", review ? "warning" : "success", [
    ["Sent", `${sent} / ${run.target}`], ["Needs review", review], ["Duration", duration],
  ]);
}
