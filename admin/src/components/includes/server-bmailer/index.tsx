"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import PageUnavailable from "@/components/common/page-unavailable";
import QuotaCard from "@/components/common/quota-card";
import CampaignProgressCard from "./campaign-progress-card";
import BmailerSkeleton from "./bmailer-skeleton";

const count = z.number().int().nonnegative();
const snapshot = z.object({
  quota: z.object({
    serverCount: count,
    available: count,
    limit: count,
    used: count,
    reserved: count,
  }),
  campaign: z.object({
    phase: z
      .enum([
        "draft",
        "ready",
        "running",
        "paused",
        "completed",
        "cancelled",
        "failed",
      ])
      .nullable(),
    sent: count,
    failed: count,
    remaining: count,
    needsReview: count,
  }),
});

export default function ServerBMailer() {
  const [data, setData] = useState<z.infer<typeof snapshot>>();
  const [failed, setFailed] = useState(false);
  const [version, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/bmailers/server", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const latest = snapshot.parse(await response.json());
        if (!controller.signal.aborted) setData(latest);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [version]);
  if (failed)
    return (
      <PageUnavailable
        page="Server BMailer"
        onRetry={() => {
          setFailed(false);
          retry((v) => v + 1);
        }}
      />
    );
  if (!data) return <BmailerSkeleton />;
  const { quota, campaign } = data;
  return (
    <div className="space-y-6">
      <QuotaCard
        title="Server Quota"
        sent={quota.used}
        limit={quota.limit}
        reserved={quota.reserved}
        note={
          !quota.serverCount
            ? "Not configured"
            : !quota.available
              ? "No ready servers"
              : undefined
        }
      />
      <CampaignProgressCard
        {...campaign}
        target={campaign.sent + campaign.failed + campaign.remaining}
      />
    </div>
  );
}
