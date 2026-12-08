"use client";

import {
  IoArrowDownOutline as ArrowDownIcon,
  IoArrowUpOutline as ArrowUpIcon,
} from "react-icons/io5";


interface StatProps {
  label: string;
  value: string;
  trend: "up" | "down";
}

function Stat({ label, value, trend }: StatProps) {
  return (
    <div>
      <p className="mb-1 text-center text-xs text-gray-500 sm:text-sm dark:text-gray-400">
        {label}
      </p>
      <p className="flex items-center justify-center gap-1 text-base font-semibold text-gray-800 sm:text-lg dark:text-white/90">
        {value}
        {trend === "up" ? (
          <ArrowUpIcon width={13} height={12} className="text-green-500" />
        ) : (
          <ArrowDownIcon size={12} className="text-red-500" />
        )}
      </p>
    </div>
  );
}

export default function MonthlyStats() {
  return (
    <div className="flex items-center justify-center gap-5 px-6 py-3 sm:gap-8 sm:py-5">
      <Stat label={"Target"} value="$20K" trend="down" />
      <div className="h-7 w-px bg-gray-200 dark:bg-gray-800" />
      <Stat label={"Revenue"} value="$70K" trend="up" />
      <div className="h-7 w-px bg-gray-200 dark:bg-gray-800" />
      <Stat label={"Today"} value="$30K" trend="up" />
    </div>
  );
}
