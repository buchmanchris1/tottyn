import ComponentCard from "@/components/common/component-card";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function ScraperSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading Scrapper">
      <ComponentCard title="Upload Files" variant="seamless">
        <div className="space-y-4">
          <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-5 dark:border-gray-700 dark:bg-gray-900">
            <Skeleton className="size-11 rounded-xl" />
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-10 w-28" />
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-900">
            <Skeleton className="size-5 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="size-5 shrink-0 rounded-full" />
            <Skeleton className="size-9 shrink-0 rounded-md" />
          </div>
        </div>
      </ComponentCard>
      <ComponentCard title="Scraping" variant="metric" action={
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-10 w-22" />
        </div>
      }>
        <div className="grid items-center gap-8 xl:grid-cols-2">
          <Skeleton className="h-60 w-full rounded-xl" />
          <div className="relative mx-auto aspect-square w-full max-w-60">
            <Skeleton className="size-full rounded-full border-32 border-gray-200 bg-transparent dark:border-gray-800 dark:bg-transparent" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        </div>
        <Skeleton className="ms-auto h-5 w-32" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Card key={index} variant="stat" size="sm">
              <Skeleton className="h-5 w-24 max-w-full" />
              <Skeleton className="h-8 w-10" />
            </Card>
          ))}
        </div>
      </ComponentCard>
    </div>
  );
}
