import PageBreadcrumb from "@/components/common/page-breadcrumb";
import DeveloperSettings from "@/components/includes/settings";

export default function SettingsPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle={"Settings"} />
      <DeveloperSettings />
    </div>
  );
}
