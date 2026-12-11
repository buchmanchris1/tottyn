import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { postgres } from "./connections.ts";
import { sendNativePush, type PushMessage } from "./native-push.ts";
import { log } from "../utils/logger.ts";
import { readNotificationMetrics } from "../utils/notification-metrics.ts";

interface Delivery {
  notification_id: string;
  device_id: string;
  attempts: number;
  created_at: Date;
  event_key: string;
  kind: string;
  title: string | null;
  message: string;
  metrics: unknown;
  href: string;
  platform: "android" | "ios";
  push_token: string | null;
}

const scraperTitles: Record<string, string> = {
  started: "Scraping started", halfway: "Scraping reached 50%", paused: "Scraping paused",
  finished: "Scraping complete", review: "Leads need review",
};

function pushMessage(job: Delivery): PushMessage {
  const attention = ["warning", "error", "alert"].includes(job.kind);
  const [source, , event] = job.event_key.split(":");
  let title = "Tottyn update";
  if (source === "scraper") {
    title = job.kind === "error" ? "Scraping failed" : scraperTitles[event] ?? title;
    if (event === "finished" && job.kind === "warning") title = "Scraping finished with issues";
  }
  const details = readNotificationMetrics(job.metrics)
    .map(([label, value]) => `${label}: ${value}`).join(" · ");
  const destination = /^\/[a-z0-9/-]*$/.test(job.href) && !job.href.startsWith("//")
    ? job.href : "/";
  return {
    id: job.notification_id, title: job.title ?? title,
    message: details || job.message || "Open Tottyn for details.",
    category: attention ? "attention" : "updates",
    priority: attention ? "high" : "normal",
    timestamp: job.created_at.toISOString(), destination,
  };
}

export async function deliverNext() {
  const lease = randomUUID();
  const { rows: [job] } = await postgres.query<Delivery>(
    `WITH candidate AS (
       SELECT notification_id, device_id FROM tottyn_mobile.deliveries
       WHERE state='pending' AND next_attempt_at <= now()
       ORDER BY next_attempt_at FOR UPDATE SKIP LOCKED LIMIT 1
     ), claimed AS (
       UPDATE tottyn_mobile.deliveries q
       SET lease=$1, attempts=q.attempts+1, next_attempt_at=now()+interval '60 seconds', updated_at=now()
       FROM candidate c WHERE q.notification_id=c.notification_id AND q.device_id=c.device_id
       RETURNING q.notification_id,q.device_id,q.attempts
     ) SELECT c.*, n.created_at,n.event_key,n.kind,n.title,n.message,n.metrics,n.href,d.platform,
       CASE WHEN u.role='Admin' AND d.approved_at IS NOT NULL AND d.revoked_at IS NULL THEN d.push_token END AS push_token
       FROM claimed c JOIN tottyn_mobile.devices d ON d.id=c.device_id
       LEFT JOIN tottyn_auth.users u ON u.id=d.user_id
       JOIN tottyn_notifications.items n ON n.id=c.notification_id`, [lease],
  );
  if (!job) return false;
  const stale = Date.now() - job.created_at.getTime() > 3600000;
  const result = !job.push_token || stale || job.attempts > 5 ? "skipped"
    : await sendNativePush(job.platform, job.push_token, pushMessage(job));
  const state = result === "retry" && job.attempts < 5 ? "pending"
    : result === "sent" ? "sent" : result === "skipped" ? "skipped" : "failed";
  await postgres.query(
    `WITH finished AS (
      UPDATE tottyn_mobile.deliveries SET state=$2, result=$3, lease=NULL, updated_at=now(),
        next_attempt_at=now()+($4::integer * interval '1 second')
      WHERE notification_id=$5 AND device_id=$6 AND lease=$1 RETURNING device_id
     )
     UPDATE tottyn_mobile.devices d SET push_token=NULL FROM finished f
     WHERE $3='invalid' AND d.id=f.device_id AND d.push_token=$7`,
    [lease, state, result, 30 * 2 ** Math.min(job.attempts - 1, 4),
      job.notification_id, job.device_id, job.push_token],
  );
  log(result === "sent" || result === "skipped" ? "info" : "error", "mobile_push_attempt", {
    notificationId: job.notification_id, platform: job.platform, attempt: job.attempts, state, result,
  });
  return true;
}

export async function runMobilePush(signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      if (await deliverNext()) continue;
    } catch {
      log("error", "mobile_push_iteration_failed");
    }
    await setTimeout(3000, undefined, { signal }).catch(() => {});
  }
}
