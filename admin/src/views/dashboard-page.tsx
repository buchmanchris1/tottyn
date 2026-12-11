"use client";

import EcommerceMetrics from "@/components/includes/dashboard/metrics";
import MonthlySalesChart from "@/components/includes/dashboard/monthly-sales-chart";
import MonthlyTarget from "@/components/includes/dashboard/monthly-target";
import StatisticsChart from "@/components/includes/dashboard/statistics-chart";
import { useEffect, useState } from "react";
import DashboardSkeleton from "@/components/includes/dashboard/dashboard-skeleton";
import PageUnavailable from "@/components/common/page-unavailable";
import { loadDashboard, type DashboardData } from "./dashboard-data";

function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>();

  async function refresh() {
    setData(await loadDashboard().catch(() => null));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    const poll = window.setInterval(() => void refresh(), 30_000);
    return () => { window.clearTimeout(timer); window.clearInterval(poll); };
  }, []);

  if (data === undefined) return <DashboardSkeleton />;
  if (!data) return <PageUnavailable page="Dashboard" onRetry={() => { setData(undefined); void refresh(); }} />;
  const leads = data.week.map((day) => day.leads);
  const sent = data.week.map((day) => day.sent);
  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 space-y-6 xl:col-span-7">
        <EcommerceMetrics today={data.today} yesterday={data.yesterday} />
        <MonthlySalesChart sent={sent} />
      </div>

      <div className="col-span-12 xl:col-span-5">
        <MonthlyTarget accepted={data.accepted} failed={data.failed ?? 0} unknown={data.unknown ?? 0} />
      </div>

      <div className="col-span-12">
        <StatisticsChart leads={leads} sent={sent} />
      </div>

    </div>
  );
}

export default DashboardPage;
