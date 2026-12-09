import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { MailerStatsSkeleton, SendEmailSkeleton } from "@/components/includes/mailers/mailer-skeleton";

export default function Loading() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Mailbox Mailer" />
      <div className="space-y-6">
        <MailerStatsSkeleton />
        <SendEmailSkeleton />
      </div>
    </div>
  );
}
