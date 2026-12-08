import PageBreadcrumb from "@/components/common/page-breadcrumb";
import MailProfileManagement from "@/components/includes/mail-profiles/management";
import MailProfileStats from "@/components/includes/mail-profiles/stats";
import { mailProfileStats } from "@/components/includes/mail-profiles/stats/data";

export default function MailProfilesPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle={"Mail Profiles"} />
      <div className="min-w-0 space-y-6">
        <MailProfileStats stats={mailProfileStats} />
        <MailProfileManagement />
      </div>
    </div>
  );
}
