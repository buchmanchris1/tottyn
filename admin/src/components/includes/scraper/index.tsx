"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import PageUnavailable from "@/components/common/page-unavailable";
import { scraperNotificationsChanged, scraperRequest, useScraperFeed } from "@/utils/scraper-client";
import ResetScraperButton from "@/components/common/reset-scraper-button";
import ProgressCard from "./progress-card";
import UploadCard from "./upload-card";
import ScraperSkeleton from "./scraper-skeleton";
import ReviewList, { type ReviewRecord } from "./review-list";
import { readSerialNumbers } from "./workbook";

interface Snapshot {
  batch: {
    id: string;
    fileName: string;
    state: "ready" | "running" | "stopped" | "complete";
    total: number;
    matched: number;
    filtered: number;
    remaining: number;
    active: boolean;
    elapsed: number;
  } | null;
  review: ReviewRecord[];
}

const actions = {
  start: { title: "Start scraping?", label: "Start", description: "Look up serial numbers and add verified contacts to the lead pool." },
  stop: { title: "Pause scraping?", label: "Pause", description: "Pause after the current lookup completes." },
  resume: { title: "Resume scraping?", label: "Resume", description: "Continue scraping the remaining serial numbers." },
};
type Action = keyof typeof actions;

export default function ScraperWorkspace() {
  const { data, unavailable, reconnect } = useScraperFeed<Snapshot>("batch");
  const [uploading, setUploading] = useState(false);
  const [changing, setChanging] = useState(false);
  const [confirmation, setConfirmation] = useState<Action>();
  const batch = data?.batch;
  const running = batch?.state === "running";
  const stopped = batch?.state === "stopped";
  const action = running ? "stop" : stopped ? "resume" : "start";

  async function upload(file: File) {
    setUploading(true);
    try {
      if (!/\.xlsx$/i.test(file.name)) {
        throw new Error("Choose an .xlsx workbook.");
      }
      const serials = await readSerialNumbers(file);
      await scraperRequest("batch", "POST", { fileName: file.name, serials });
      window.dispatchEvent(new Event(scraperNotificationsChanged));
      reconnect();
      toast.success("Workbook ready.");
    } catch (failure) {
      toast.error((failure as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function update(action: Action | "remove") {
    if (!batch?.id) return;
    setChanging(true);
    try {
      await scraperRequest("batch", action === "remove" ? "DELETE" : "PATCH", { id: batch.id, action });
      setConfirmation(undefined);
      reconnect();
    } catch (failure) {
      toast.error((failure as Error).message);
    } finally {
      setChanging(false);
    }
  }

  if (unavailable) return <PageUnavailable page="Scrapper" onRetry={reconnect} />;

  return (
    <div>
      <PageBreadcrumb pageTitle="Scrapper" />
      {!data ? <ScraperSkeleton /> : (
    <div className="space-y-6">
      <UploadCard
        fileName={batch?.fileName}
        status={batch?.state ?? "ready"}
        running={!data || running || stopped || changing}
        uploading={uploading}
        removing={changing && !confirmation}
        onFile={upload}
        onRemove={() => void update("remove")}
      />
      <ProgressCard
        total={batch?.total ?? 0}
        matched={batch?.matched ?? 0}
        filtered={batch?.filtered ?? 0}
        review={data.review.length}
        remaining={batch?.remaining ?? 0}
        active={Number(batch?.active ?? false)}
        running={running}
        elapsed={batch?.elapsed ?? 0}
        action={action}
        disabled={!batch || batch.state === "complete" || changing || uploading}
        pending={changing && Boolean(confirmation)}
        onAction={() => setConfirmation(action)}
        resetAction={<ResetScraperButton scope="scraper" allowed={!!batch && !batch.active && !running && !changing && !uploading}
          onReset={reconnect} />}
      />
      {batch && data.review.length > 0 && (
        <ReviewList key={batch.id} batchId={batch.id} records={data.review} onUpdate={reconnect} />
      )}
      {confirmation && <ConfirmationDialog
        open
        pending={changing}
        onOpenChange={(open) => { if (!open) setConfirmation(undefined); }}
        title={actions[confirmation].title}
        description={actions[confirmation].description}
        confirmLabel={actions[confirmation].label}
        confirmVariant={confirmation === "stop" ? "destructive" : "default"}
        onConfirm={() => void update(confirmation)}
      />}
    </div>
      )}
    </div>
  );
}
