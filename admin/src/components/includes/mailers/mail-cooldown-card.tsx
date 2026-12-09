"use client";

import ComponentCard from "@/components/common/component-card";
import { useTheme } from "@/context/theme-context";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

interface MailCooldownCardProps {
  progress: number;
  remainingSeconds: number;
}

export default function MailCooldownCard({
  progress,
  remainingSeconds,
}: MailCooldownCardProps) {
  const { theme } = useTheme();
  const disabled = remainingSeconds <= 0;
  const options: ApexOptions = {
    chart: {
      fontFamily: "Outfit, sans-serif",
      sparkline: { enabled: true },
    },
    colors: ["#9CB9FF"],
    plotOptions: {
      radialBar: {
        startAngle: -90,
        endAngle: 90,
        hollow: { size: "80%" },
        track: {
          background: theme === "dark" ? "#1E2640" : "#E4E7EC",
          strokeWidth: "100%",
          margin: 5,
        },
        dataLabels: { show: false },
      },
    },
    fill: {
      type: "gradient",
      gradient: {
        type: "horizontal",
        colorStops: [
          { offset: 0, color: "#9CB9FF", opacity: 1 },
          { offset: 100, color: "#465FFF", opacity: 1 },
        ],
      },
    },
    stroke: { lineCap: "round" },
    tooltip: { enabled: false },
  };

  return (
    <ComponentCard title="Cooldown" variant="metric">
      <div className="relative mx-auto max-w-90">
        <div aria-hidden="true" className="h-45 overflow-hidden">
          <ReactApexChart
            options={options}
            series={[progress]}
            type="radialBar"
            height={330}
          />
        </div>
        <div className="absolute inset-x-0 bottom-2.5 flex flex-col items-center gap-2">
          <p className={`text-heading-five font-semibold tabular-nums sm:text-heading-four ${disabled ? "text-gray-400 dark:text-gray-500" : "text-gray-800 dark:text-white/90"}`}>
            {remainingSeconds}s
          </p>
          <p className={`text-sm sm:text-base ${disabled ? "text-gray-400 dark:text-gray-500" : "text-gray-500 dark:text-gray-400"}`}>
            Remaining
          </p>
        </div>
      </div>
    </ComponentCard>
  );
}
