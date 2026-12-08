import type { Metadata } from "next";

import DashboardPage from "@/views/dashboard-page";

export const metadata: Metadata = {
  title: "TOTTYN",
  description:
    "TOTTYN is the trademark campaign tool. It's the only tool you need while running camapaign.",
};

export default function Dashboard() {
  return <DashboardPage />;
}
