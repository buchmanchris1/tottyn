import PageBreadcrumb from "@/components/common/page-breadcrumb";
import MailProfilesSkeleton from "@/components/includes/mail-profiles/skeleton";

export default function Loading() {
  return <><PageBreadcrumb pageTitle="Mail Profiles" /><MailProfilesSkeleton /></>;
}
