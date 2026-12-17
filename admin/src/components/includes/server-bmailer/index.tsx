"use client";

import { useEffect, useState } from "react";
import ComponentCard from "@/components/common/component-card";
import PageUnavailable from "@/components/common/page-unavailable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import BmailerSkeleton from "./bmailer-skeleton";
import CampaignProgressCard from "./campaign-progress-card";
import SimulationPanel from "./simulation-panel";
import { stages } from "./simulation";
import { z } from "zod";

const counter = z.number().int().nonnegative();
const snapshotSchema = z.object({
  deliveryHold: z.string().min(1),
  deliveryAuthorized: z.literal(false),
  statuses: z.record(z.enum(stages), counter),
  quota: z.object({
    dailyLimit: counter,
    limit: counter,
    used: counter,
    reserved: counter,
    remaining: counter,
    resetTimezone: z.string(),
    lastUsageUpdate: z.string().nullable(),
    serverCount: counter,
    available: counter,
  }),
  pool: z.object({
    leads: counter,
    uniqueAddresses: counter,
    recipients: counter,
    suppressed: counter,
    unauthorized: counter,
  }),
});

type Snapshot = z.infer<typeof snapshotSchema>;

export default function ServerBMailer() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [simulation, setSimulation] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void fetch("/api/bmailers/server", { cache: "no-store", signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = snapshotSchema.parse(await response.json());
        if (!signal.aborted) setSnapshot(data);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [revision]);

  if (failed)
    return (
      <PageUnavailable
        page="Server BMailer"
        onRetry={() => {
          setFailed(false);
          setRevision((n) => n + 1);
        }}
      />
    );
  if (!snapshot) return <BmailerSkeleton />;
  const { quota, pool } = snapshot;
  return (
    <div className="space-y-6">
      <ComponentCard
        title={simulation ? "Simulation" : "Server Quota"}
        variant="metric"
        action={
          <Button
            variant="black"
            onClick={() => setSimulation((value) => !value)}
          >
            {simulation ? "Exit simulation" : "Try simulation"}
          </Button>
        }
      >
        <p
          role="status"
          className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
        >
          Production delivery on hold. {snapshot.deliveryHold}
          {simulation &&
            " This browser uses fictional recipients. Exiting clears the simulation."}
        </p>
        {!simulation && (
          <>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {[
                ["Daily limit per server", quota.dailyLimit],
                ["Configured total", quota.limit],
                ["Used today", quota.used],
                ["Reserved", quota.reserved],
                ["Remaining capacity", quota.remaining],
                [
                  "Available servers",
                  `${quota.available} / ${quota.serverCount}`,
                ],
                [
                  "Last usage update",
                  quota.lastUsageUpdate
                    ? new Date(quota.lastUsageUpdate).toLocaleString()
                    : "No timestamp",
                ],
                ["Daily reset", `Midnight · ${quota.resetTimezone}`],
                ["Total leads", pool.leads],
                ["Unique addresses", pool.uniqueAddresses],
                ["Suppressed", pool.suppressed],
                ["Eligible recipients", pool.recipients],
              ].map(([label, value]) => (
                <Card key={label} variant="stat" size="sm">
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    {label}
                  </dt>
                  <dd className="text-lg font-bold wrap-anywhere text-gray-800 tabular-nums dark:text-white/90">
                    {value.toLocaleString("en")}
                  </dd>
                </Card>
              ))}
            </dl>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {pool.unauthorized.toLocaleString()} addresses without
              communication authorization. Available capacity cannot be used
              while delivery is on hold.
            </p>
          </>
        )}
      </ComponentCard>
      {simulation ? (
        <SimulationPanel />
      ) : (
        <CampaignProgressCard
          title="Latest server campaign"
          statuses={snapshot.statuses}
          resetAction={
            <Button variant="destructive" disabled className="w-22">
              Reset
            </Button>
          }
        />
      )}
    </div>
  );
}
