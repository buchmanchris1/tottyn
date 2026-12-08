import MailProfileStatCard from "./stat-card";
import type { MailProfileStat } from "./types";

interface MailProfileStatsProps {
  stats: readonly MailProfileStat[];
}

export default function MailProfileStats({ stats }: MailProfileStatsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">
      {stats.map((stat) => (
        <MailProfileStatCard key={stat.label} {...stat} />
      ))}
    </div>
  );
}
