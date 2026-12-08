"use client";

import ConfirmationDialog from "@/components/common/confirmation-dialog";
import MailboxQuotaCard from "@/components/common/mailbox-quota-card";
import { useEffect, useState } from "react";
import CampaignProgressCard from "./campaign-progress-card";
import { availableLeads, quota, type Campaign } from "./data";
import CampaignDialog from "./modals/campaign-dialog";

const previewIntervalMs = 850;

export default function MailboxBulkMailer() {
  const [stage, setStage] = useState<"setup" | "review" | null>(null);
  const [draft, setDraft] = useState<Campaign>();
  const [target, setTarget] = useState(200);
  const [processed, setProcessed] = useState(84);
  const [running, setRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(
    Math.floor((84 * previewIntervalMs) / 1000),
  );

  const failed = hasRun ? Math.floor(processed / 25) : 2;
  const sent = processed - failed;
  const batchSize =
    draft?.scope === "custom" ? Number(draft.emailCount) : availableLeads;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      const next = processed + 1;
      setProcessed(next);
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
      if (next >= target) setRunning(false);
    }, previewIntervalMs);
    return () => window.clearTimeout(timer);
  }, [processed, running, startedAt, target]);

  return (
    <div className="space-y-6">
      <MailboxQuotaCard {...quota} showDailyLimit />
      <CampaignProgressCard
        target={target}
        sent={sent}
        failed={failed}
        running={running}
        elapsed={elapsed}
        onSetup={() => {
          setDraft(undefined);
          setStage("setup");
        }}
        onStop={() => {
          setElapsed(Math.floor((Date.now() - startedAt) / 1000));
          setRunning(false);
        }}
      />
      {stage === "setup" && (
        <CampaignDialog
          draft={draft}
          onClose={() => setStage(null)}
          onReview={(campaign) => {
            setDraft(campaign);
            setStage("review");
          }}
        />
      )}
      <ConfirmationDialog
        open={stage === "review"}
        onOpenChange={(open) => {
          if (!open) setStage("setup");
        }}
        title="Are you sure you want to start bulking?"
        description={`Proceed with ${draft?.mode === "live" ? "Single Bulking" : "Multiple Bulking"} using the selected settings for ${batchSize} of the leads currently in the pool?`}
        confirmLabel="Bulk"
        confirmVariant="default"
        onConfirm={() => {
          setTarget(batchSize);
          setProcessed(0);
          setStartedAt(Date.now());
          setElapsed(0);
          setHasRun(true);
          setRunning(batchSize > 0);
          setStage(null);
        }}
      />
    </div>
  );
}
