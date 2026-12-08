import { Card } from "@/components/ui/card";
import Image from "next/image";
import type { MailProfileStat } from "./types";

export default function MailProfileStatCard({
  label,
  count,
  imageSrc,
}: MailProfileStat) {
  return (
    <Card variant="stat">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            {label}
          </p>
          <p className="text-heading-five font-bold text-gray-800 tabular-nums dark:text-white/90">
            {count}
          </p>
        </div>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 dark:bg-brand-500/15">
          <Image
            src={imageSrc}
            alt=""
            width={28}
            height={28}
            className="object-contain"
          />
        </span>
      </div>
    </Card>
  );
}
