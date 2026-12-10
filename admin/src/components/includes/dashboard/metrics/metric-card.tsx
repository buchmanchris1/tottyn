"use client";

import { Badge } from "@/components/ui/badge";
import {
  IoArrowDownOutline as ArrowDownIcon,
  IoArrowUpOutline as ArrowUpIcon,
} from "react-icons/io5";
import { cn } from "@/utils";
import React from "react";

export interface MetricCardProps {
  icon: React.ReactNode;
  title: string;
  value: string | number;
  change?: string;
  comparison?: string;
  direction?: "up" | "down";
  badge?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

export default function MetricCard({
  icon,
  title,
  value,
  change,
  comparison,
  direction = "up",
  badge,
  className,
  children,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-gray-200 bg-white p-5 md:p-6 dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-white/90 [&>svg]:size-6">
        {icon}
      </div>

      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <span className="text-sm text-gray-500 dark:text-gray-400">
            {title}
          </span>
          <h4 className="mt-2 text-title-sm font-bold text-gray-800 dark:text-white/90">
            {value}
          </h4>
        </div>

        <div className="flex flex-col items-end gap-1">
          {badge !== undefined ? (
            badge
          ) : change ? (
            <Badge color={direction === "down" ? "error" : "success"}>
              {direction === "down" ? (
                <ArrowDownIcon size={12} className="text-error-500" />
              ) : (
                <ArrowUpIcon width={13} height={12} />
              )}
              {change}
            </Badge>
          ) : null}
          {comparison ? (
            <span className="text-xs text-gray-500 dark:text-gray-400">{comparison}</span>
          ) : null}
        </div>
      </div>

      {children}
    </div>
  );
}
