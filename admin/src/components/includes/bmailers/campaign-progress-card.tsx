"use client";

import ComponentCard from "@/components/common/component-card";
import WorkflowLoader from "@/components/common/workflow-loader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  IoPlay as PlayIcon,
  IoSquare as SquareIcon,
} from "react-icons/io5";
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
const labels = ["Sent", "Failed", "Remaining"];
const options: ApexOptions = {
  chart: { fontFamily: "Outfit, sans-serif", sparkline: { enabled: true } },
  labels,
  colors: ["#465fff", "#7592ff", "#dde8ff"],
  stroke: { width: 0 },
  legend: { show: false },
  dataLabels: { enabled: false },
  tooltip: { enabled: false },
  plotOptions: { pie: { expandOnClick: false, donut: { size: "72%" } } },
};

function CampaignTimer({ runId, startedAt, running }: { runId?: string; startedAt?: string; running: boolean }) {
  const [tick, setTick] = useState(0);
  const runKey = runId ?? "";
  const context = `${runKey}:${running}`;
  useEffect(() => {
    if (!runKey || !running) return;
    const interval = window.setInterval(() => {
      setTick((current) => current + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [context, runKey, running]);

  const time = (() => {
    let initial = running && startedAt
      ? Math.max(0, Math.floor((Date.now() - Date.parse(startedAt)) / 1000))
      : 0;
    if (runKey) {
      try {
        const saved = JSON.parse(localStorage.getItem(`bmailer:elapsed:${runKey}`) ?? "null");
        if (Number.isFinite(saved?.elapsedSeconds) && typeof saved?.running === "boolean") {
          initial = saved.elapsedSeconds + (running && saved.running && Number.isFinite(saved.updatedAt)
            ? Math.max(0, Math.floor((Date.now() - saved.updatedAt) / 1000))
            : 0);
        }
      } catch {
        // Fall back to the run start time when local timer data is unavailable.
      }
    }
    return initial + (running ? tick : 0);
  })();

  useEffect(() => {
    if (!runKey) return;
    try {
      const previous = JSON.parse(localStorage.getItem(`bmailer:elapsed:${runKey}`) ?? "null");
      const storedSeconds = Number.isFinite(previous?.elapsedSeconds) ? previous.elapsedSeconds : 0;
      const seconds = Math.max(storedSeconds, time);
      localStorage.setItem(`bmailer:elapsed:${runKey}`, JSON.stringify({ elapsedSeconds: seconds, running, updatedAt: Date.now() }));
    } catch {
      // The visible timer continues even if browser storage is unavailable.
    }
  }, [runKey, running, time]);

  const display = [Math.floor(time / 3600), Math.floor(time / 60) % 60, time % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return (
    <p role="timer" aria-label={`Campaign duration ${display}`} className="whitespace-nowrap text-center text-sm text-gray-500 tabular-nums dark:text-gray-400">
      {display}
    </p>
  );
}

interface CampaignProgressCardProps {
  target: number;
  campaignType?: "live" | "existing";
  campaignTargets?: number[];
  sent: number;
  failed: number;
  needsReview: number;
  running: boolean;
  paused?: boolean;
  runId?: string;
  startedAt?: string;
  onSetup: () => void;
  onStop: () => void;
  canStart?: boolean;
  resetAction?: ReactNode;
}

export default function CampaignProgressCard({
  target,
  campaignType,
  campaignTargets = [],
  sent,
  failed,
  needsReview,
  running,
  paused = false,
  runId,
  startedAt,
  onSetup,
  onStop,
  canStart = true,
  resetAction,
}: CampaignProgressCardProps) {
  const processed = sent + failed;
  const remaining = Math.max(0, target - processed);
  const percent = target
    ? Math.min(100, Math.floor((processed / target) * 100))
    : 0;
  const stats = [
    { label: labels[0], value: sent, dot: "bg-brand-500" },
    { label: labels[1], value: failed, dot: "bg-brand-400" },
    { label: labels[2], value: remaining, dot: "bg-brand-100" },
    { label: "Needs review", value: needsReview, dot: "bg-gray-400" },
  ];

  return (
    <ComponentCard
      title="Send Bulk Email"
      variant="metric"
      action={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!running && !paused && !canStart}
            onClick={running || paused ? onStop : onSetup}
          >
            {running ? (
              <SquareIcon size={28} aria-hidden className="size-5" />
            ) : (
              <PlayIcon size={28} aria-hidden className="size-5" />
            )}
            {running ? "Pause Bulking" : paused ? "Resume Bulking" : "Start Bulking"}
          </Button>
          {resetAction}
        </div>
      }
    >
      <div className="grid items-center gap-8 xl:grid-cols-2">
        <WorkflowLoader running={running} nodes={workflowNodes} />
        <div className="relative mx-auto w-full max-w-60">
          <div aria-hidden="true" className="aspect-square">
            {target ? (
              <ReactApexChart
                type="donut"
                options={options}
                series={[sent, failed, remaining]}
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
            <CampaignTimer runId={runId} startedAt={startedAt} running={running} />
          </div>
        </div>
      </div>
      {campaignType && <div className="flex justify-end">
        <div className="flex w-fit flex-col items-start gap-1 text-sm text-gray-500 dark:text-gray-400">
        <p>Automation type <strong className="ms-1 font-semibold text-gray-800 dark:text-gray-100">{campaignType === "live" ? "Single Bulking" : "Multiple Bulking"}</strong></p>
        {campaignType === "live" ? (
          <p>Target <strong className="ms-1 font-semibold text-gray-800 tabular-nums dark:text-gray-100">{(campaignTargets[0] ?? target).toLocaleString("en")}</strong></p>
        ) : campaignTargets.map((campaignTarget, index) => (
          <p key={index}>Campaign {index + 1} Target <strong className="ms-1 font-semibold text-gray-800 tabular-nums dark:text-gray-100">{campaignTarget.toLocaleString("en")}</strong></p>
        ))}
        </div>
      </div>}
      <dl className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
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
