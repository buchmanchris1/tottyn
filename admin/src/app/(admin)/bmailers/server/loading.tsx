import PageBreadcrumb from "@/components/common/page-breadcrumb";
import BmailerSkeleton from "@/components/includes/server-bmailer/bmailer-skeleton";

export default function Loading() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Server BMailer" />
      <BmailerSkeleton />
    </div>
  );
}
