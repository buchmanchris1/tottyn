import PageBreadcrumb from "@/components/common/page-breadcrumb";
import LeadsSkeleton from "@/components/includes/leads/pool/leads-skeleton";

export default function Loading() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Leads" />
      <LeadsSkeleton />
    </div>
  );
}
