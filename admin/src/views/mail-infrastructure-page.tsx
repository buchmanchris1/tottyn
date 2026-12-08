import SendingSettings from "@/components/includes/developer/mail-infrastructure/sending-settings";
import SmtpAccounts from "@/components/includes/developer/mail-infrastructure";
import PageBreadcrumb from "@/components/common/page-breadcrumb";

export default function MailInfrastructurePage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Mail Infrastructure" />
      <div className="space-y-6">
        <SmtpAccounts />
        <SendingSettings />
      </div>
    </div>
  );
}
