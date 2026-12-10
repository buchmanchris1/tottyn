"use client";

import EcommerceMetrics from "@/components/includes/dashboard/metrics";
import MonthlySalesChart from "@/components/includes/dashboard/monthly-sales-chart";
import MonthlyTarget from "@/components/includes/dashboard/monthly-target";
import StatisticsChart from "@/components/includes/dashboard/statistics-chart";

function DashboardPage() {
  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 space-y-6 xl:col-span-7">
        <EcommerceMetrics />
        <MonthlySalesChart />
      </div>

      <div className="col-span-12 xl:col-span-5">
        <MonthlyTarget />
      </div>

      <div className="col-span-12">
        <StatisticsChart />
      </div>

    </div>
  );
}

export default DashboardPage;
