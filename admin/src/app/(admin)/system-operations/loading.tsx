import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ComponentCard from "@/components/common/component-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <PageBreadcrumb pageTitle="System Operations" />
      <div role="status" aria-label="Loading System Operations" className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {["Database", "Redis", "Backend"].map((name) => (
            <div key={name} className="rounded-2xl border border-gray-200 bg-white p-5 md:p-6 dark:border-gray-800 dark:bg-white/3">
              <Skeleton className="size-12 rounded-xl" />
              <Skeleton className="mt-5 h-4 w-20" />
              <div className="mt-2 flex items-center justify-between gap-3">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
            </div>
          ))}
        </div>
        <ComponentCard title="API Control" variant="seamless" action={<Skeleton className="h-10 w-20" />}>
          <div className="-mx-5 sm:-mx-6">
          <div className="flex justify-between gap-4 px-5 pb-3 text-sm font-medium sm:px-6">
            <span>API</span><span>Access</span>
          </div>
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className="flex justify-between gap-4 border-t border-gray-200 px-5 py-3 sm:px-6 dark:border-gray-800">
              <Skeleton className="h-6 w-32 max-w-full" />
              <Skeleton className="h-6 w-13" />
            </div>
          ))}
          </div>
        </ComponentCard>
        <div className="flex justify-end border-t border-gray-200 pt-6 dark:border-gray-800">
          <Skeleton className="h-10 w-36" />
        </div>
      </div>
    </>
  );
}
