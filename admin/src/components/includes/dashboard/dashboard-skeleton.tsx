import { Skeleton } from "@/components/ui/skeleton";

function MetricSkeleton() {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 md:p-6 dark:border-gray-800 dark:bg-white/3">
      <Skeleton className="size-12 rounded-xl" />
      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32 max-w-full" />
          <Skeleton className="h-6 w-20" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="ms-auto h-3 w-20" />
        </div>
      </div>
    </div>
  );
}

function DailyOutreachSkeleton() {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-5 pt-5 pb-5 sm:px-6 sm:pt-6 dark:border-gray-800 dark:bg-white/3">
      <Skeleton className="h-6 w-36" />
      <div className="mt-6 flex h-56 items-end justify-between gap-3 border-b border-gray-100 px-2 dark:border-gray-800 sm:px-6">
        {[44, 62, 52, 82, 42, 35, 58].map((height, index) => (
          <div key={index} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <Skeleton className="w-full max-w-12 rounded-t-lg rounded-b-none" style={{ height: `${height}%` }} />
            <Skeleton className="mb-2 h-3 w-7 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

function InboxPlacementSkeleton() {
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-1 flex-col justify-between px-5 pt-5 pb-5 sm:px-6 sm:pt-6 sm:pb-8">
        <Skeleton className="h-6 w-40" />
        <div className="flex flex-col items-center py-8">
          <div className="relative h-36 w-64 max-w-full overflow-hidden">
            <Skeleton className="absolute inset-x-5 top-0 aspect-square rounded-full border-12 border-gray-300 bg-transparent dark:border-gray-700 dark:bg-transparent" />
            <div className="absolute inset-x-14 top-14 flex flex-col items-center gap-2">
              <Skeleton className="h-10 w-20" />
              <Skeleton className="h-4 w-28" />
            </div>
          </div>
          <Skeleton className="mt-5 h-5 w-64 max-w-full" />
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-gray-200 border-t border-gray-200 px-3 py-4 dark:divide-gray-800 dark:border-gray-800 sm:px-6 sm:py-5">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex flex-col items-center gap-2 px-1 sm:px-3">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-6 w-12" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

function PerformanceTrendsSkeleton() {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-5 pt-5 pb-5 sm:px-6 sm:pt-6 dark:border-gray-800 dark:bg-white/3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 w-64 max-w-full rounded-lg" />
      </div>
      <div className="mt-6 flex h-64 flex-col justify-between">
        <div className="flex flex-1 flex-col justify-between">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-4 border-b border-gray-100 dark:border-gray-800">
              <Skeleton className="h-3 w-8 shrink-0" />
              <div className="h-px flex-1 bg-gray-100 dark:bg-gray-800" />
            </div>
          ))}
        </div>
        <div className="flex justify-between gap-2 ps-12 pt-3">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-3 w-8" />
          ))}
        </div>
      </div>
      <div className="mt-6 flex justify-center gap-6">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  );
}

export default function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 space-y-6 xl:col-span-7">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
          <MetricSkeleton />
          <MetricSkeleton />
        </div>
        <DailyOutreachSkeleton />
      </div>
      <div className="col-span-12 xl:col-span-5">
        <InboxPlacementSkeleton />
      </div>
      <div className="col-span-12">
        <PerformanceTrendsSkeleton />
      </div>
      <span className="sr-only">Loading dashboard</span>
    </div>
  );
}
