import ComponentCard from "@/components/common/component-card";

export default function MailInfrastructureSkeleton() {
  return (
    <div role="status" aria-label="Loading Mail Infrastructure" className="space-y-6">
      <ComponentCard title="SMTP Accounts" variant="seamless">
        <div className="space-y-3 motion-safe:animate-pulse">
          {Array.from({ length: 5 }, (_, index) => <div key={index} className="h-12 rounded-lg bg-gray-100 dark:bg-gray-800" />)}
        </div>
      </ComponentCard>
      <div className="grid gap-6 md:grid-cols-2">
        {["Mailbox Sending Limit", "Cooldown Range"].map((title) => (
          <ComponentCard key={title} title={title} variant="seamless">
            <div className="h-11 rounded-lg bg-gray-100 motion-safe:animate-pulse dark:bg-gray-800" />
          </ComponentCard>
        ))}
      </div>
    </div>
  );
}
