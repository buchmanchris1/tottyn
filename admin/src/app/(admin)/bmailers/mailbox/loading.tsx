import PageBreadcrumb from "@/components/common/page-breadcrumb";
import BmailerSkeleton from "@/components/includes/bmailers/bmailer-skeleton";

export default function Loading() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Mailbox BMailer" />
      <BmailerSkeleton />
    </div>
  );
}
