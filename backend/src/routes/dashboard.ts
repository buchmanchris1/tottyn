import { Router } from "express";
import { postgres } from "../services/connections.ts";
import { session } from "./auth.ts";

export const dashboardRouter = Router();
dashboardRouter.get("/", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const user = await session(req);
  if (!user || !["Admin", "Developer"].includes(user.role)) {
    return res.status(user ? 403 : 401).json({ error: { message: "Dashboard access required." } });
  }
  const { rows } = await postgres.query<{ leads: number; sent: number; today: boolean; yesterday: boolean; weekday: number | null; accepted: number; failed: number; unknown: number }>(`
    WITH calendar AS (
      SELECT (now() AT TIME ZONE 'Asia/Karachi')::date AS today,
        date_trunc('week', now() AT TIME ZONE 'Asia/Karachi')::date AS monday
    ), current_run AS (
      SELECT id FROM tottyn_mail.bulk_runs
      ORDER BY (status IN ('running', 'paused')) DESC, started_at DESC LIMIT 1
    ), outcomes AS (
      SELECT count(*) FILTER (WHERE s.status='sent')::int AS accepted,
        count(*) FILTER (WHERE s.status='failed')::int AS failed,
        count(*) FILTER (WHERE s.status='unknown')::int AS unknown
      FROM tottyn_mail.sends s JOIN current_run r ON r.id=s.bulk_run_id CROSS JOIN calendar
      WHERE COALESCE(s.sent_at, s.finalized_at) >= GREATEST(
        today::timestamp AT TIME ZONE 'Asia/Karachi',
        (SELECT cleared_at FROM tottyn_analytics.reset_marker WHERE singleton)
      )
    )
    SELECT COALESCE(a.leads, 0)::int AS leads, COALESCE(a.sent, 0)::int AS sent,
      day = today AS today, day = today - 1 AS yesterday,
      CASE WHEN day >= monday THEN day - monday END AS weekday,
      outcomes.*
    FROM calendar CROSS JOIN outcomes CROSS JOIN LATERAL generate_series(0, today - LEAST(today - 1, monday)) AS offsets(n)
    CROSS JOIN LATERAL (SELECT today - n AS day) dates
    LEFT JOIN tottyn_analytics.daily a USING (day)
  `);
  const week = Array.from({ length: 7 }, () => ({ leads: 0, sent: 0 }));
  for (const row of rows) {
    if (row.weekday !== null) week[row.weekday] = { leads: row.leads, sent: row.sent };
  }
  const counts = (row: (typeof rows)[number] | undefined) => ({ leads: row?.leads ?? 0, sent: row?.sent ?? 0 });
  return res.json({ today: counts(rows.find((row) => row.today)), yesterday: counts(rows.find((row) => row.yesterday)),
    week, accepted: rows[0]?.accepted ?? 0, failed: rows[0]?.failed ?? 0, unknown: rows[0]?.unknown ?? 0 });
});
