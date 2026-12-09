"use client";

import PageBreadcrumb from "@/components/common/page-breadcrumb";
import PageUnavailable from "@/components/common/page-unavailable";
import MailProfileManagement from "@/components/includes/mail-profiles/management";
import MailProfileStats from "@/components/includes/mail-profiles/stats";
import { mailProfileStats } from "@/components/includes/mail-profiles/stats/data";
import MailProfilesSkeleton from "@/components/includes/mail-profiles/skeleton";
import { useMailProfiles } from "@/components/includes/mail-profiles/use-mail-profiles";

export default function MailProfilesPage() {
  const { data, failed, refresh } = useMailProfiles();
  return (
    <div>
      <PageBreadcrumb pageTitle="Mail Profiles" />
      {failed ? <PageUnavailable page="Mail Profiles" onRetry={refresh} /> : data ? (
        <div className="min-w-0 space-y-6">
          <MailProfileStats stats={mailProfileStats(data)} />
          <MailProfileManagement data={data} onUpdate={refresh} />
        </div>
      ) : <MailProfilesSkeleton />}
    </div>
  );
}
