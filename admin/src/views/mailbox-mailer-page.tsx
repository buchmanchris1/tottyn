import PageBreadcrumb from "@/components/common/page-breadcrumb";
import MailerStats from "@/components/includes/mailers";
import SendEmailForm from "@/components/includes/mailers/send-email-form";

export default function MailboxMailerPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle={"Mailbox Mailer"} />
      <div className="space-y-6">
        <MailerStats />
        <SendEmailForm />
      </div>
    </div>
  );
}
