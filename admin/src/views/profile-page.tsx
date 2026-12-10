import PageBreadcrumb from "@/components/common/page-breadcrumb";
import PersonalInformationSection from "@/components/includes/profile/personal-information";
import SecuritySection from "@/components/includes/profile/security";

function ProfilePage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Settings" />
      <div className="space-y-6">
        <PersonalInformationSection />
        <SecuritySection />
      </div>
    </div>
  );
}

export default ProfilePage;
