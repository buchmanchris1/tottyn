import { cn } from "@/utils";
import type { SecurityItemProps } from "./types";

export default function SecurityItem({
  title,
  description,
  action,
  className,
}: SecurityItemProps) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-4 py-4 first:pt-0 sm:flex-row sm:items-center",
        className,
      )}
    >
      <div>
        <h4 className="mb-1 text-base font-medium text-gray-800 dark:text-white/90">
          {title}
        </h4>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {description}
        </p>
      </div>
      <div className="flex shrink-0 items-center">{action}</div>
    </div>
  );
}
