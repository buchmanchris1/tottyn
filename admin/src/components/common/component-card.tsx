import { cn } from "@/utils";

interface ComponentCardProps {
  title: React.ReactNode;
  children: React.ReactNode;
  className?: string; // Additional custom classes for styling
  desc?: string; // Description text
  action?: React.ReactNode;
  variant?: "default" | "metric" | "seamless";
}

const ComponentCard: React.FC<ComponentCardProps> = ({
  title,
  children,
  className = "",
  desc = "",
  action,
  variant = "default",
}) => {
  const isMetric = variant === "metric";
  const isSeamless = variant === "seamless";

  return (
    <div
      className={cn(
        "rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3",
        isMetric && "flex h-full min-w-0 flex-col dark:bg-gray-900",
        className,
      )}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
            {title}
          </h3>
          {desc && (
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {desc}
            </p>
          )}
        </div>
        {action}
      </div>

      {/* Card Body */}
      <div
        className={cn(
          "px-5 pb-5 sm:px-6 sm:pb-6",
          isMetric || isSeamless
            ? "pt-8"
            : "mt-4 border-t border-gray-100 pt-4 dark:border-gray-800",
        )}
      >
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  );
};

export default ComponentCard;
