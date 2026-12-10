"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatisticTab } from "./data";

interface CardHeaderProps {
  selectedTab: StatisticTab;
  onTabChange: (tab: StatisticTab) => void;
}

const tabs: StatisticTab[] = ["overview", "acquisition", "outreach"];

export default function CardHeader({
  selectedTab,
  onTabChange,
}: CardHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Performance trends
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
                {tab === "overview"
                  ? "Overview"
                  : tab === "acquisition"
                    ? "Acquisition"
                    : "Outreach"}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

      </div>
    </div>
  );
}
