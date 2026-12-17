"use client";

import ComponentCard from "@/components/common/component-card";
import WorkflowLoader from "@/components/common/workflow-loader";
import { TextButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useState } from "react";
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
const labels = [
  "Queued",
  "Accepted",
  "Delivered",
  "Bounced",
  "Failed",
  "Unsubscribed",
] as const;
const options: ApexOptions = {
  chart: { fontFamily: "Outfit, sans-serif", sparkline: { enabled: true } },
  labels: [...labels],
  colors: ["#98a2b3", "#465fff", "#00d66f", "#ff8904", "#fb2c36", "#bf79f9"],
  stroke: { width: 0 },
  legend: { show: false },
  dataLabels: { enabled: false },
  tooltip: { enabled: false },
  plotOptions: { pie: { expandOnClick: false, donut: { size: "72%" } } },
};

function CampaignTimer({
  elapsedMs,
  live,
}: {
  elapsedMs: number;
  live: boolean;
}) {
  const [additionalMs, setAdditionalMs] = useState(0);
  useEffect(() => {
    if (!live) return;
    const anchor = performance.now();
    const timer = window.setInterval(
      () => setAdditionalMs(performance.now() - anchor),
      250,
    );
    return () => window.clearInterval(timer);
  }, [live]);

  const time = Math.floor((elapsedMs + additionalMs) / 1000);

  const display = [
    Math.floor(time / 3600),
    Math.floor(time / 60) % 60,
    time % 60,
  ]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return (
    <p
      role="timer"
      title="Active campaign time, excluding pauses"
      aria-label={`Active campaign time ${display}`}
      className="text-center text-sm whitespace-nowrap text-gray-500 tabular-nums dark:text-gray-400"
    >
      {display}
    </p>
  );
}

interface CampaignProgressCardProps {
  statuses: Record<Lowercase<(typeof labels)[number]>, number>;
  target: number;
  campaignType?: "live" | "existing";
  campaignTargets?: number[];
  running: boolean;
  paused?: boolean;
  elapsedMs?: number;
  onSetup: () => void;
  onStop: () => void;
  canStart?: boolean;
  pending: boolean;
  resetAction?: ReactNode;
}

export default function CampaignProgressCard({
  target,
  campaignType,
  campaignTargets = [],
  statuses,
  running,
  paused = false,
  elapsedMs = 0,
  onSetup,
  onStop,
  canStart = true,
  pending,
  resetAction,
}: CampaignProgressCardProps) {
  const series = [
    statuses.queued,
    statuses.accepted,
    statuses.delivered,
    statuses.bounced,
    statuses.failed,
    statuses.unsubscribed,
  ];
  const total = series.reduce((sum, count) => sum + count, 0);
  const dots = [
    "bg-gray-400",
    "bg-brand-500",
    "bg-green-500",
    "bg-orange-400",
    "bg-red-500",
    "bg-purple-400",
  ];
  const stats = labels.map((label, i) => ({
    label,
    value: series[i],
    dot: dots[i],
  }));

  return (
    <ComponentCard
      title="Send Bulk Email"
      variant="metric"
      action={
        <div className="flex items-center gap-2">
          <TextButton
            type="button"
            variant="black"
            className="w-22"
            pending={pending}
            disabled={!running && !canStart}
            onClick={running || paused ? onStop : onSetup}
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
            {running || paused ? (
              <CampaignTimer
                key={`${elapsedMs}:${running}`}
                elapsedMs={elapsedMs}
                live={running}
              />
            ) : (
              <span className="text-sm text-gray-500 dark:text-gray-400">
                Recipients
              </span>
            )}
          </div>
        </div>
      </div>
      {campaignType && (
        <div className="flex justify-end">
          <div className="flex w-fit flex-col items-start gap-1 text-sm text-gray-500 dark:text-gray-400">
            <p>
              Automation type{" "}
              <strong className="ms-1 font-semibold text-gray-800 dark:text-gray-100">
                {campaignType === "live"
                  ? "Single Bulking"
                  : "Multiple Bulking"}
              </strong>
            </p>
            {campaignType === "live" ? (
              <p>
                Target{" "}
                <strong className="ms-1 font-semibold text-gray-800 tabular-nums dark:text-gray-100">
                  {(campaignTargets[0] ?? target).toLocaleString("en")}
                </strong>
              </p>
            ) : (
              campaignTargets.map((campaignTarget, index) => (
                <p key={index}>
                  Campaign {index + 1} Target{" "}
                  <strong className="ms-1 font-semibold text-gray-800 tabular-nums dark:text-gray-100">
                    {campaignTarget.toLocaleString("en")}
                  </strong>
                </p>
              ))
            )}
          </div>
        </div>
      )}
      <h4 className="font-medium text-gray-800 dark:text-white/90">
        Latest campaign
      </h4>
      <dl className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
        {stats.map(({ label, value, dot }) => (
          <Card key={label} variant="stat" size="sm">
            <dt className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400">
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
