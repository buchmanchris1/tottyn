import ComponentCard from "@/components/common/component-card";
import { Card } from "@/components/ui/card";

const bar = "animate-pulse rounded bg-gray-100 dark:bg-gray-800";

function StatSkeleton() {
  return (
    <Card variant="stat" size="sm" className="gap-4">
      <div className={`h-4 w-24 ${bar}`} />
      <div className={`h-8 w-16 ${bar}`} />
    </Card>
  );
}

export default function BmailerSkeleton() {
  return (
    <div role="status" aria-label="Loading mailbox bulk mailer" className="space-y-6 motion-safe:animate-pulse">
      <ComponentCard title="Mailbox Quota" variant="metric">
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div className={`h-8 w-28 ${bar}`} />
            <div className={`h-4 w-12 ${bar}`} />
          </div>
          <div className={`h-1.5 w-full ${bar}`} />
          <div className="flex justify-between gap-2">
            <div className={`h-4 w-16 ${bar}`} />
            <div className={`h-4 w-24 ${bar}`} />
          </div>
        </div>
        <dl className="flex items-center justify-between gap-3 border-t border-gray-200 pt-4 dark:border-gray-800">
          <dt className={`h-4 w-20 ${bar}`} />
          <dd className={`h-4 w-24 ${bar}`} />
        </dl>
      </ComponentCard>

      <ComponentCard
        title="Send Bulk Email"
        variant="metric"
        action={<div className="flex gap-2"><div className={`h-10 w-36 rounded-lg ${bar}`} /><div className={`h-10 w-22 rounded-lg ${bar}`} /></div>}
      >
        <div className="grid items-center gap-8 xl:grid-cols-2">
          <div className={`h-64 w-full rounded-xl ${bar}`} />
          <div className="relative mx-auto aspect-square w-full max-w-60">
            <div className="size-full rounded-full border-32 border-gray-100 dark:border-gray-800" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <div className={`h-8 w-16 ${bar}`} />
              <div className={`h-4 w-16 ${bar}`} />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <StatSkeleton key={index} />)}
        </div>
      </ComponentCard>
    </div>
  );
}
