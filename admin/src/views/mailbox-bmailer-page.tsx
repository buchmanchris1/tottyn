import PageBreadcrumb from "@/components/common/page-breadcrumb";
import MailboxBulkMailer from "@/components/includes/bmailers";

export default function MailboxBMailerPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle={"Mailbox BMailer"} />
      <MailboxBulkMailer />
    </div>
  );
}
