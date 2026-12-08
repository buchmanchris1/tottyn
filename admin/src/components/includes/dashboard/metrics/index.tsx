"use client";

import {
  IoCubeOutline as BoxIcon,
  IoPeopleOutline as UsersIcon,
} from "react-icons/io5";
import MetricCard from "./metric-card";

export default function EcommerceMetrics() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6">
      <MetricCard
        icon={<UsersIcon />}
        title={"Customers"}
        value="3,782"
        change="11.01%"
        direction="up"
      />
      <MetricCard
        icon={<BoxIcon />}
        title={"Orders"}
        value="5,359"
        change="9.05%"
        direction="down"
      />
    </div>
  );
}
