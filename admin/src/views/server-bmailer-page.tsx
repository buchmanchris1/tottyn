import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ServerBMailer from "@/components/includes/server-bmailer";

export default function ServerBMailerPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle={"Server BMailer"} />
      <ServerBMailer />
    </div>
  );
}
