export interface NotificationItem {
  id: string;
  kind: "alert" | "warning" | "info" | "success" | "error";
  message: string;
  timestamp: string;
  href: string;
  unread: boolean;
}
