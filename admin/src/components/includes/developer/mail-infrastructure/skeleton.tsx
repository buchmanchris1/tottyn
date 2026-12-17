"use client";

import ServerApis from "./server-apis";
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
      <ServerApis />
      {["Mailbox", "Server"].map(kind => <div key={kind} className="grid gap-6 md:grid-cols-2">
        {[kind + " Sending Limit", kind === "Server" ? "Server Cooldown Range" : "Cooldown Range"].map((title) => (
          <ComponentCard key={title} title={title} variant="seamless">
            <div className={title.endsWith("Cooldown Range") ? "grid grid-cols-2 gap-4" : undefined}>
              <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-11 w-full" /></div>
              {title.endsWith("Cooldown Range") && <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-11 w-full" /></div>}
            </div>
            <Skeleton className="ms-auto h-10 w-full md:w-36" />
          </ComponentCard>
        ))}
      </div>)}
    </div>
  );
}
