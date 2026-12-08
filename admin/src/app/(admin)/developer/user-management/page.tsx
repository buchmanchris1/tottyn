import type { Metadata } from "next";

import UserManagementPage from "@/views/user-management-page";

export const metadata: Metadata = {
  title: "User Management | TOTTYN",
};

export default function UserManagement() {
  return <UserManagementPage />;
}
