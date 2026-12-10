import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <div><PageBreadcrumb pageTitle="System Operations" /><div className="mt-8 space-y-4" aria-label="Loading System Operations"><Skeleton className="h-28 w-full" /><Skeleton className="h-64 w-full" /></div></div>;
}
