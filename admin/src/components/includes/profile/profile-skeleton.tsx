import ComponentCard from "@/components/common/component-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProfileSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading profile">
      <ComponentCard title="Personal Information" variant="seamless" action={<Skeleton className="h-9 w-18" />}>
        <div className="flex items-center gap-4 sm:gap-6">
          <Skeleton className="size-16 shrink-0 rounded-full sm:size-20" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-52 max-w-full" />
            <Skeleton className="h-4 w-16" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {["First Name", "Last Name", "Username", "Email address", "Role"].map((label) => (
            <div key={label} className="space-y-1 sm:space-y-2">
              <div className="text-xs text-gray-500 sm:text-sm dark:text-gray-400">{label}</div>
              <Skeleton className="h-5 w-32 max-w-full sm:h-6" />
            </div>
          ))}
        </div>
      </ComponentCard>
      <ComponentCard title="Security" variant="seamless">
        <div className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-48 max-w-full" />
          </div>
          <Skeleton className="h-10 w-42" />
        </div>
      </ComponentCard>
    </div>
  );
}
