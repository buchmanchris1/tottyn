"use client";

import dynamic from "next/dynamic";
import DashboardSkeleton from "./dashboard-skeleton";

const DashboardPage = dynamic(() => import("@/views/dashboard-page"), {
  ssr: false,
  loading: () => <DashboardSkeleton />,
});

export default function DashboardContent() {
  return <DashboardPage />;
}
