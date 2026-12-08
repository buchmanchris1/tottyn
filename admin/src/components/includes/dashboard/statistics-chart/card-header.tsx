"use client";

import { statisticsLabels } from "@/utils/ui-labels";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IoCalendar as CalendarIcon } from "react-icons/io5";
import flatpickr from "flatpickr";
import { useEffect, useRef } from "react";
import { StatisticTab } from "./data";

interface CardHeaderProps {
  selectedTab: StatisticTab;
  onTabChange: (tab: StatisticTab) => void;
  onDateRangeChange: (dates: [Date, Date]) => void;
}

const tabs: StatisticTab[] = ["overview", "sales", "revenue"];

export default function CardHeader({
  selectedTab,
  onTabChange,
  onDateRangeChange,
}: CardHeaderProps) {
  const datePickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!datePickerRef.current) return;

    const today = new Date();
    const startDate = new Date();
    startDate.setDate(today.getDate() - 30);

    const fp = flatpickr(datePickerRef.current, {
      mode: "range",
      static: true,
      monthSelectorType: "static",
      dateFormat: "d M",
      defaultDate: [startDate, today],
      clickOpens: true,
      prevArrow:
        '<svg class="stroke-current" width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12.5 15L7.5 10L12.5 5" stroke="" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      nextArrow:
        '<svg class="stroke-current" width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7.5 15L12.5 10L7.5 5" stroke="" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      onChange: (selectedDates) => {
        if (selectedDates.length === 2) {
          onDateRangeChange([selectedDates[0], selectedDates[1]]);
        }
      },
    });

    return () => {
      if (!Array.isArray(fp)) {
        fp.destroy();
      }
    };
  }, [onDateRangeChange]);

  return (
    <div className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {"Statistics"}
        </h3>
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
        <Tabs
          value={selectedTab}
          onValueChange={(value) => {
            const tab = tabs.find((item) => item === value);
            if (tab) onTabChange(tab);
          }}
        >
          <TabsList aria-label="Statistics views">
            {tabs.map((tab) => (
              <TabsTrigger key={tab} value={tab}>
                {statisticsLabels[tab]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative inline-flex items-center">
          <CalendarIcon className="pointer-events-none absolute inset-s-3 top-1/2 z-10 -translate-y-1/2 text-gray-500 dark:text-gray-400" />
          <input
            ref={datePickerRef}
            className="h-9 w-40 cursor-pointer rounded-lg border border-gray-200 bg-white ps-9 pe-3 text-sm font-medium text-gray-700 shadow-theme-xs outline-none hover:bg-gray-50 focus:border-brand-300 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700/50"
            placeholder={"Select date range"}
          />
        </div>
      </div>
    </div>
  );
}
