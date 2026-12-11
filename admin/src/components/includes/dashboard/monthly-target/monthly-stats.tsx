import { useTheme } from "@/context/theme-context";

export default function MonthlyStats({ accepted, failed, unknown }: { accepted: number; failed: number; unknown: number }) {
  const { theme } = useTheme();
  const stats = [
    { label: "Accepted", value: accepted.toLocaleString() },
    { label: "Failed", value: failed.toLocaleString() },
    { label: "Unconfirmed", value: unknown.toLocaleString() },
  ];

  return (
    <div className="grid grid-cols-3 divide-x divide-gray-200 border-t border-gray-200 px-3 py-4 dark:divide-gray-800 dark:border-gray-800 sm:px-6 sm:py-5">
      {stats.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col items-center gap-1 px-1 text-center sm:px-3">
          <p className="text-xs text-gray-500 sm:text-sm dark:text-gray-400">{label}</p>
          <p
            className="text-base font-semibold tabular-nums sm:text-lg"
            style={{ color: theme === "dark" ? "#FFFFFF" : "#1D2939" }}
          >
            {value}
          </p>
        </div>
      ))}
    </div>
  );
}
