import {
  IoCheckmarkCircle as CircleCheckIcon,
  IoNotifications as BellIcon,
  IoWarning as TriangleAlertIcon,
  IoCloseCircle as XIcon,
  IoClipboardOutline as ReviewIcon,
} from "react-icons/io5";
import { cn } from "@/utils";
import type { NotificationItem } from "./types";

const blue =
  "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300";

const appearance = {
  alert: {
    Icon: ReviewIcon,
    color: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  },
  warning: {
    Icon: TriangleAlertIcon,
    color:
      "bg-yellow-50 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300",
  },
  info: {
    Icon: BellIcon,
    color: blue,
  },
  success: {
    Icon: CircleCheckIcon,
    color:
      "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300",
  },
  error: {
    Icon: XIcon,
    color: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  },
};

const timestampFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Karachi",
});

interface NotificationRowProps {
  item: NotificationItem;
}

export default function NotificationRow({ item }: NotificationRowProps) {
  const { Icon, color } = appearance[item.kind];

  return (
    <>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          color,
        )}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="block min-w-0 flex-1 text-start">
        {item.title && (
          <span className="block text-sm font-semibold text-gray-800 dark:text-white/90">
            {item.title}
          </span>
        )}
        {item.message && (
          <span className="block text-sm text-gray-800 dark:text-white/90">
            {item.message}
          </span>
        )}
        {!!item.metrics?.length && (
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-600 dark:text-gray-300">
            {item.metrics.map(([label, value]) => (
              <span key={label}>
                {label} <strong className="font-semibold tabular-nums text-gray-800 dark:text-white/90">{value}</strong>
              </span>
            ))}
          </span>
        )}
        <time
          className="mt-1 block text-xs text-gray-500 dark:text-gray-400"
          dateTime={item.timestamp}
        >
          {timestampFormat.format(new Date(item.timestamp))}
        </time>
      </span>
    </>
  );
}
