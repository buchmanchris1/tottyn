export interface NotificationItem {
  id: string;
  kind: "alert" | "warning" | "info" | "success" | "error";
  title: string | null;
  metrics: [label: string, value: string | number][] | null;
  message: string;
  timestamp: string;
  href: string;
  unread: boolean;
}
