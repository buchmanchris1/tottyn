import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <div><PageBreadcrumb pageTitle="Access Activity" /><div className="mt-8 space-y-4" aria-label="Loading Access Activity"><Skeleton className="h-28 w-full" /><Skeleton className="h-64 w-full" /></div></div>;
}
