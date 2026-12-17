import ComponentCard from "@/components/common/component-card";

const placeholder = "rounded bg-gray-100 dark:bg-gray-800";

export function MailerStatsSkeleton() {
  return (
    <div role="status" aria-label="Loading mailbox statistics" className="grid grid-cols-1 gap-4 motion-safe:animate-pulse md:gap-6 lg:grid-cols-2">
      <ComponentCard title="Mailbox Quota" variant="metric">
        <div className="h-45 space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div className={`h-8 w-24 ${placeholder}`} />
            <div className={`h-4 w-12 ${placeholder}`} />
          </div>
          <div className={`h-1.5 w-full ${placeholder}`} />
          <div className="flex justify-between gap-2">
            <div className={`h-4 w-12 ${placeholder}`} />
            <div className={`h-4 w-20 ${placeholder}`} />
          </div>
        </div>
      </ComponentCard>
      <ComponentCard title="Cooldown" variant="metric">
        <div className="relative mx-auto flex h-45 max-w-90 flex-col items-center justify-end gap-2 pb-2.5">
          <svg aria-hidden="true" viewBox="0 0 360 180" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 size-full text-gray-100 dark:text-gray-800">
            <path d="M 40,170 A 140,140 0 1,1 320,170" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" />
          </svg>
          <div className={`h-8 w-14 ${placeholder}`} />
          <div className={`h-4 w-20 ${placeholder}`} />
        </div>
      </ComponentCard>
    </div>
  );
}

export function SendEmailSkeleton() {
  return (
    <ComponentCard title="Send Email" variant="seamless">
      <div role="status" aria-label="Loading email form" className="space-y-6 motion-safe:animate-pulse">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className={index < 3 ? "space-y-2 lg:col-span-2" : "space-y-2 lg:col-span-3"}>
              <div className={`h-5 w-20 ${placeholder}`} />
              <div className={`h-11 w-full rounded-lg ${placeholder}`} />
              {index === 4 && <div className={`h-5 w-32 ${placeholder}`} />}
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <div className={`h-11 w-40 rounded-lg ${placeholder}`} />
        </div>
      </div>
    </ComponentCard>
  );
}
