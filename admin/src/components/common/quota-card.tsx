import ComponentCard from "@/components/common/component-card";
import { Progress } from "@/components/ui/progress-bar";

interface QuotaCardProps {
  title?: string;
  sent: number;
  limit: number;
  reserved?: number;
  note?: string;
  showDailyLimit?: boolean;
}

export default function QuotaCard({
  sent,
  reserved = 0,
  note,
  limit,
  title = "Mailbox Quota",
  showDailyLimit = false,
}: QuotaCardProps) {
  const usage = limit > 0 ? (sent / limit) * 100 : 0;
  const remaining = Math.max(limit - sent - reserved, 0);

  return (
    <ComponentCard title={title} variant="metric">
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-heading-five font-semibold text-gray-800 tabular-nums dark:text-white/90">
            {sent.toLocaleString("en")}
            <span className="ms-1 text-base font-normal text-gray-500 dark:text-gray-400">
              / {limit.toLocaleString("en")}
            </span>
          </p>
          <span className="text-base font-semibold text-brand-600 tabular-nums dark:text-brand-400">
            {usage.toFixed(1)}%
          </span>
        </div>
        <Progress
          value={Math.min(usage, 100)}
          aria-label="Daily sending limit used"
          aria-valuetext={`${sent} of ${limit} emails sent`}
        />
        <div className="flex flex-wrap justify-between gap-2 text-sm text-gray-500 dark:text-gray-400">
          <span>{sent.toLocaleString("en")} sent</span>
          {reserved > 0 && <span>{reserved.toLocaleString("en")} reserved</span>}
          <span>{remaining.toLocaleString("en")} remaining</span>
        </div>
      </div>
      {note && <p className="text-sm text-gray-500 dark:text-gray-400">{note}</p>}
      {showDailyLimit && (
        <dl className="flex items-center justify-between gap-3 border-t border-gray-200 pt-4 text-sm dark:border-gray-800">
          <dt className="text-gray-500 dark:text-gray-400">Daily limit</dt>
          <dd className="font-semibold text-gray-800 tabular-nums dark:text-white/90">
            {limit.toLocaleString("en")} emails
          </dd>
        </dl>
      )}
    </ComponentCard>
  );
}
