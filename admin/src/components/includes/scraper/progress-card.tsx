import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  IoPlay as PlayIcon,
  IoSquare as StopIcon,
} from "react-icons/io5";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import WorkflowLoader from "./workflow-loader";

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

const colors = ["#00d66f", "#bf79f9", "#ff8904", "#ffb900", "#98a2b3"];
const labels = ["Leads scraped", "Filtered out", "In progress", "Waiting", "Needs review"];

const options: ApexOptions = {
  chart: {
    fontFamily: "Outfit, sans-serif",
    sparkline: { enabled: true },
    animations: { enabled: true, speed: 250 },
  },
  labels,
  colors,
  legend: { show: false },
  dataLabels: { enabled: false },
  tooltip: { enabled: false },
  stroke: { width: 0 },
  plotOptions: { pie: { expandOnClick: false, donut: { size: "72%" } } },
};

interface ProgressCardProps {
  total: number;
  matched: number;
  filtered: number;
  review: number;
  active: number;
  running: boolean;
  elapsed: number;
  action: "start" | "stop" | "resume";
  disabled: boolean;
  onAction: () => void;
}

export default function ProgressCard({
  total,
  matched,
  filtered,
  review,
  active,
  running,
  elapsed,
  action,
  disabled,
  onAction,
}: ProgressCardProps) {
  const processed = matched + filtered + review;
  const remaining = total - processed;
  const percent = total ? Math.floor((processed / total) * 100) : 0;
  const series = [matched, filtered, active, remaining - active, review];
  const time = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;

  return (
    <ComponentCard
      title="Scraping"
      variant="metric"
      action={
        <Button type="button" variant="outline" disabled={disabled} onClick={onAction}>
          {action === "stop" ? <StopIcon className="size-5" /> : <PlayIcon className="size-5" />}
          {action === "stop" ? "Stop Scraping" : action === "resume" ? "Resume Scraping" : "Start Scraping"}
        </Button>
      }
    >
      <div className="grid items-center gap-8 xl:grid-cols-2">
        <WorkflowLoader running={running} />
        <div className="relative mx-auto w-full max-w-60">
          <div aria-hidden="true" className="aspect-square">
            {total ? (
              <ReactApexChart
                type="donut"
                options={options}
                series={series}
                width="100%"
                height="100%"
              />
            ) : (
              <div className="size-full rounded-full border-32 border-gray-100 dark:border-gray-800" />
            )}
          </div>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-heading-five font-semibold text-gray-800 tabular-nums dark:text-white/90">
              {percent}%
            </p>
            <p className="text-sm text-gray-500 tabular-nums dark:text-gray-400">
              {time} elapsed
            </p>
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: labels[0], value: matched, dot: "bg-green-500" },
          { label: labels[1], value: filtered, dot: "bg-purple-400" },
          { label: labels[2], value: active, dot: "bg-orange-400" },
          { label: "Remaining", value: remaining, dot: "bg-amber-400" },
          { label: labels[4], value: review, dot: "bg-gray-400" },
          { label: "Total file records", value: total },
        ].map(({ label, value, dot }) => (
          <Card key={label} variant="stat" size="sm">
            <dt className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400">
              {dot && (
                <span className={`size-2.5 shrink-0 rounded-full ${dot}`} />
              )}
              {label}
            </dt>
            <dd className="text-heading-five font-bold text-gray-800 tabular-nums dark:text-white/90">
              {value.toLocaleString()}
            </dd>
          </Card>
        ))}
      </dl>
    </ComponentCard>
  );
}
