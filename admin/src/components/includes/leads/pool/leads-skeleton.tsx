import ComponentCard from "@/components/common/component-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function LeadsSkeleton() {
  return (
    <div role="status" aria-label="Loading leads">
      <ComponentCard title="Leads Pool" variant="seamless" action={
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-10 w-22" />
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-10 w-22" />
        </div>
      }>
        <div aria-hidden="true" className="-mx-5 -mb-5 overflow-hidden rounded-b-2xl border-t border-gray-100 sm:-mx-6 sm:-mb-6 dark:border-gray-800">
          <div className="divide-y divide-gray-100 overflow-hidden dark:divide-gray-800">
            {Array.from({ length: 11 }, (_, row) => (
              <div key={row} className={`grid grid-cols-6 items-center gap-6 px-5 sm:px-6 ${row ? "h-15" : "h-11"}`}>
                {Array.from({ length: 6 }, (_, column) => (
                  <Skeleton key={column} className={row ? "h-4 w-full max-w-32" : "h-3 w-full max-w-24"} />
                ))}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 sm:px-6 dark:border-gray-800">
            <Skeleton className="h-4 w-12" />
            <div className="flex gap-2">
              {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="size-9" />)}
            </div>
          </div>
        </div>
      </ComponentCard>
    </div>
  );
}
