import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SettingsTable from "@/components/common/record-management/settings-table";
import { userSettings } from "@/components/includes/developer/user-management/data";

export default function Loading() {
  return <>
    <PageBreadcrumb pageTitle="User Management" />
    <div role="status" aria-label="Loading users">
      <SettingsTable section={userSettings([])} loading />
    </div>
  </>;
}
