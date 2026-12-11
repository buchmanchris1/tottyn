"use client";

import {
  IoCubeOutline as BoxIcon,
  IoPeopleOutline as UsersIcon,
} from "react-icons/io5";
import MetricCard from "./metric-card";

type Counts = { leads: number; sent: number };

function compare(today: number, yesterday: number) {
  if (!yesterday) return { comparison: today ? "No prior-day activity" : "vs prior day", change: today ? undefined : "0%" };
  return {
    change: `${(Math.abs(today - yesterday) / yesterday * 100).toFixed(2)}%`,
    direction: today < yesterday ? "down" as const : "up" as const,
    comparison: "vs prior day",
  };
}

export default function EcommerceMetrics({ today, yesterday }: { today: Counts; yesterday: Counts }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
      <MetricCard
        icon={<UsersIcon />}
        title={"Lead acquisition"}
        value={today.leads.toLocaleString()}
        {...compare(today.leads, yesterday.leads)}
      />
      <MetricCard
        icon={<BoxIcon />}
        title={"Email Sent"}
        value={today.sent.toLocaleString()}
        {...compare(today.sent, yesterday.sent)}
      />
    </div>
  );
}
