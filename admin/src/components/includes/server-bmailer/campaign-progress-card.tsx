"use client";

import ComponentCard from "@/components/common/component-card";
import WorkflowLoader from "@/components/common/workflow-loader";
import { TextButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import Image from "next/image";
import { stages, type Counts } from "./simulation";
import type { ReactNode } from "react";

const workflowNodes = [
  "/images/bulk-mailing-step-01.svg",
  "/images/bulk-mailing-step-02.svg",
  "/images/bulk-mailing-step-03.svg",
].map((src) => (
  <Image
    key={src}
    src={src}
    alt=""
    width={32}
    height={32}
    className="size-6 object-contain sm:size-8"
  />
));

const ReactApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});
const labels = stages.map((stage) =>
  stage === "accepted"
    ? "SMTP accepted"
    : stage[0].toUpperCase() + stage.slice(1),
);
const options: ApexOptions = {
  chart: { fontFamily: "Outfit, sans-serif", sparkline: { enabled: true } },
  labels: [...labels],
  colors: [
    "#98a2b3",
    "#ffb900",
    "#465fff",
    "#00d66f",
    "#fb2c36",
    "#ff8904",
    "#bf79f9",
    "#667085",
  ],
  stroke: { width: 0 },
  legend: { show: false },
  dataLabels: { enabled: false },
  tooltip: { enabled: false },
  plotOptions: { pie: { expandOnClick: false, donut: { size: "72%" } } },
};

interface CampaignProgressCardProps {
  statuses: Counts;
  running?: boolean;
  paused?: boolean;
  canStart?: boolean;
  onAction?: () => void;
  resetAction: ReactNode;
  title?: string;
}

export default function CampaignProgressCard({
  statuses,
  running = false,
  paused = false,
  canStart = false,
  onAction,
  resetAction,
  title = "Send Bulk Email",
}: CampaignProgressCardProps) {
  const series = stages.map((stage) => statuses[stage]);
  const total = series.reduce((sum, count) => sum + count, 0);
  const dots = [
    "bg-gray-400",
    "bg-amber-400",
    "bg-brand-500",
    "bg-green-500",
    "bg-red-500",
    "bg-orange-400",
    "bg-purple-400",
    "bg-gray-500",
  ];
  const stats = labels.map((label, i) => ({
    label,
    value: series[i],
    dot: dots[i],
  }));

  return (
    <ComponentCard
      title={title}
      variant="metric"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <TextButton
            type="button"
            variant="black"
            className="w-22"
            pending={false}
            disabled={!running && !paused && !canStart}
            onClick={onAction}
          >
            {running ? "Pause" : paused ? "Resume" : "Start"}
          </TextButton>
          {resetAction}
        </div>
      }
    >
      <div className="grid items-center gap-8 xl:grid-cols-2">
        <WorkflowLoader running={running} nodes={workflowNodes} />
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
              {total.toLocaleString("en")}
            </p>
            <span className="text-sm text-gray-500 dark:text-gray-400">
              Recipients
            </span>
          </div>
        </div>
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400">
        SMTP accepted means the server took the message. Delivered requires a
        separate delivery confirmation.
      </p>
      <dl className="grid w-full grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(({ label, value, dot }) => (
          <Card key={label} variant="stat" size="sm">
            <dt className="flex items-center gap-2 text-sm font-medium wrap-anywhere text-gray-500 dark:text-gray-400">
              {dot && (
                <span
                  aria-hidden
                  className={`size-2.5 shrink-0 rounded-full ${dot}`}
                />
              )}
              {label}
            </dt>
            <dd className="text-heading-five font-bold text-gray-800 tabular-nums dark:text-white/90">
              {value.toLocaleString("en")}
            </dd>
          </Card>
        ))}
      </dl>
    </ComponentCard>
  );
}
