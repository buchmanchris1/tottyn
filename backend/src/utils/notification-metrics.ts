export type NotificationMetric = [label: string, value: string | number];

export function readNotificationMetrics(metrics: unknown): NotificationMetric[] {
  if (!Array.isArray(metrics)) return [];
  return metrics.filter((entry: unknown): entry is NotificationMetric => {
    if (!Array.isArray(entry) || entry.length !== 2) return false;
    const [label, value] = entry;
    return typeof label === "string" && Boolean(label.trim())
      && (typeof value === "string" || (typeof value === "number" && Number.isFinite(value)));
  });
}
