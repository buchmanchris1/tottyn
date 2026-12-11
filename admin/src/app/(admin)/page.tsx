import type { Metadata } from "next";

import DashboardContent from "@/components/includes/dashboard/dashboard-content";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "TOTTYN",
  description: "Lead acquisition and outreach dashboard.",
};

export default async function Dashboard() {
  await requirePageRole(["Admin", "Developer"]);
  return <DashboardContent />;
}
