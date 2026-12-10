import type { Metadata } from "next";
import { requirePageRole } from "@/utils/auth-server";
import SystemOperationsPage from "@/views/system-operations-page";

export const metadata: Metadata = { title: "System Operations | TOTTYN" };

export default async function SystemOperations() {
  await requirePageRole(["Developer"]);
  return <SystemOperationsPage />;
}
