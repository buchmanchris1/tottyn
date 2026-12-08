import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ProfileSkeleton from "@/components/includes/profile/profile-skeleton";

export default function Loading() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Profile" />
      <ProfileSkeleton />
    </div>
  );
}
