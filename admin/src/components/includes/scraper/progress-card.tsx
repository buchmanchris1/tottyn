import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  IoPlay as PlayIcon,
  IoSquare as StopIcon,
} from "react-icons/io5";
import type { ApexOptions } from "apexcharts";
import { useEffect, useState, type ReactNode } from "react";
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
  remaining: number;
  active: number;
  running: boolean;
  elapsed: number;
  action: "start" | "stop" | "resume";
  disabled: boolean;
  onAction: () => void;
  resetAction?: ReactNode;
}

function ScrapingTimer({ seconds, running }: { seconds: number; running: boolean }) {
  const [additionalSeconds, setAdditionalSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const interval = window.setInterval(() => {
      setAdditionalSeconds(Math.floor((performance.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const time = seconds + additionalSeconds;
  const display = [Math.floor(time / 3600), Math.floor(time / 60) % 60, time % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
  return (
    <p role="timer" title="Active scraping time, excluding pauses" aria-label={`Active scraping time ${display}`}
      className="whitespace-nowrap text-center text-sm text-gray-500 tabular-nums dark:text-gray-400">
      {display}
    </p>
  );
}

export default function ProgressCard({
  total,
  matched,
  filtered,
  review,
  remaining,
  active,
  running,
  elapsed,
  action,
  disabled,
  onAction,
  resetAction,
}: ProgressCardProps) {
  const processed = total - remaining;
  const percent = total ? Math.floor((processed / total) * 100) : 0;
  const series = [matched, filtered, active, remaining - active, review];

  return (
    <ComponentCard
      title="Scraping"
      variant="metric"
      action={
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={disabled} onClick={onAction}>
            {action === "stop" ? <StopIcon className="size-5" /> : <PlayIcon className="size-5" />}
            {action === "stop" ? "Stop Scraping" : action === "resume" ? "Resume Scraping" : "Start Scraping"}
          </Button>
          {resetAction}
        </div>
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
            <ScrapingTimer key={`${elapsed}:${running}`} seconds={elapsed} running={running} />
          </div>
        </div>
      </div>
      <p className="text-end text-sm text-gray-500 dark:text-gray-400">
        Total file records <strong className="ms-1 text-gray-800 tabular-nums dark:text-gray-100">{total.toLocaleString()}</strong>
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[
          { label: labels[0], value: matched, dot: "bg-green-500" },
          { label: labels[1], value: filtered, dot: "bg-purple-400" },
          { label: labels[2], value: active, dot: "bg-orange-400" },
          { label: "Remaining", value: remaining, dot: "bg-amber-400" },
          { label: labels[4], value: review, dot: "bg-gray-400" },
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
