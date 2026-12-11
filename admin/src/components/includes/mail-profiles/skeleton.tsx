import ComponentCard from "@/components/common/component-card";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function MailProfilesSkeleton() {
  return (
    <div role="status" aria-label="Loading Mail Profiles" className="space-y-6 motion-safe:animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} variant="stat">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-10" /></div>
              <Skeleton className="size-11 rounded-xl" />
            </div>
          </Card>
        ))}
      </div>
      <ComponentCard title="Mail Profiles Management" variant="seamless">
        <div className="h-10 w-56 rounded-lg bg-gray-100 dark:bg-gray-800" />
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {Array.from({ length: 10 }, (_, index) => <div key={index} className="flex h-15 items-center gap-8"><div className="h-4 w-32 rounded bg-gray-100 dark:bg-gray-800" /><div className="h-4 w-20 rounded bg-gray-100 dark:bg-gray-800" /></div>)}
        </div>
      </ComponentCard>
    </div>
  );
}
