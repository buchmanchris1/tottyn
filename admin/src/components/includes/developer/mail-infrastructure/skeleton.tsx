"use client";

import ComponentCard from "@/components/common/component-card";
import SettingsTable from "@/components/common/record-management/settings-table";
import { Skeleton } from "@/components/ui/skeleton";

export default function MailInfrastructureSkeleton() {
  return (
    <div role="status" aria-label="Loading Mail Infrastructure" className="space-y-6">
      <SettingsTable
        loading
        section={{ title: "SMTP Accounts", item: "SMTP Account", fields: [
          { name: "name", label: "Name" }, { name: "email", label: "Email" },
        ], rows: [] }}
        extraColumns={[
          { label: "Provider", before: "name", render: () => null },
          { label: "Status", render: () => null },
        ]}
      />
      <div className="grid gap-6 md:grid-cols-2">
        {["Mailbox Sending Limit", "Cooldown Range"].map((title) => (
          <ComponentCard key={title} title={title} variant="seamless">
            <div className={title === "Cooldown Range" ? "grid grid-cols-2 gap-4" : undefined}>
              <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-11 w-full" /></div>
              {title === "Cooldown Range" && <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-11 w-full" /></div>}
            </div>
            <Skeleton className="ms-auto h-10 w-full md:w-36" />
          </ComponentCard>
        ))}
      </div>
    </div>
  );
}
