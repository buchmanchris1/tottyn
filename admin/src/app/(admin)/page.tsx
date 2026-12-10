import type { Metadata } from "next";

import DashboardPage from "@/views/dashboard-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "TOTTYN",
  description:
    "TOTTYN is the campaign tool. It's the only tool you need while running camapaign.",
};

export default async function Dashboard() {
  await requirePageRole(["Admin", "Developer"]);
  return <DashboardPage />;
}
