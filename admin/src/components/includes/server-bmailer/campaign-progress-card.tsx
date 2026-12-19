"use client";

import ComponentCard from "@/components/common/component-card";
import WorkflowLoader from "@/components/common/workflow-loader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import Image from "next/image";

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

interface CampaignProgressCardProps {
  phase: string | null;
  target: number;
  sent: number;
  failed: number;
  needsReview: number;
}

export default function CampaignProgressCard({
  phase,
  target,
  sent,
  failed,
  needsReview,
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
      title="BMailing"
      variant="metric"
      action={
        <div className="flex items-center gap-2">
          <Button type="button" variant="black" className="w-22" disabled>
            Start
          </Button>
          <Button type="button" variant="destructive" className="w-22" disabled>
            Reset
          </Button>
        </div>
      }
    >
      <div className="grid items-center gap-8 xl:grid-cols-2">
        <WorkflowLoader running={phase === "running"} nodes={workflowNodes} />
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
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {phase ? phase[0].toUpperCase() + phase.slice(1) : "Idle"}
            </p>
          </div>
        </div>
      </div>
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
