import PageBreadcrumb from "@/components/common/page-breadcrumb";
import UsersCard from "@/components/includes/developer/user-management";

export default function UserManagementPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="User Management" />
      <UsersCard />
    </div>
  );
}
