import type { Metadata } from "next";
import { requirePageRole } from "@/utils/auth-server";
import UserManagementPage from "@/views/user-management-page";

export const metadata: Metadata = { title: "User Management | TOTTYN" };

export default async function UserManagement() {
  await requirePageRole(["Developer"]);
  return <UserManagementPage />;
}
