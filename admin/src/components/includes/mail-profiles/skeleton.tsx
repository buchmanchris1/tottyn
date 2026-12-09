import ComponentCard from "@/components/common/component-card";

export default function MailProfilesSkeleton() {
  return (
    <div role="status" aria-label="Loading Mail Profiles" className="space-y-6 motion-safe:animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3" />)}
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
