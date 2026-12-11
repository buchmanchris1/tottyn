"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { scraperNotificationsChanged, scraperRequest } from "@/utils/scraper-client";

export default function ResetScraperButton({ allowed, scope, onReset }: {
  allowed: boolean;
  scope: "leads" | "scraper";
  onReset: () => void;
}) {
  const [preparing, setPreparing] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [confirmation, setConfirmation] = useState<{ ticket: string; deadline: number }>();
  const [seconds, setSeconds] = useState(0);
  const loading = preparing || flushing;

  useEffect(() => {
    if (!confirmation) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((confirmation.deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(interval);
    }, 200);
    return () => window.clearInterval(interval);
  }, [confirmation]);

  async function prepare() {
    setPreparing(true);
    try {
      const { ticket, waitMs } = await scraperRequest<{ ticket: string; waitMs: number }>("flush", "POST", { scope });
      setSeconds(Math.ceil(waitMs / 1000));
      setConfirmation({ ticket, deadline: Date.now() + waitMs });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open the reset confirmation.");
    } finally {
      setPreparing(false);
    }
  }

  async function flush() {
    if (!confirmation || !allowed || seconds || flushing) return;
    setFlushing(true);
    try {
      await scraperRequest("flush", "DELETE", { ticket: confirmation.ticket });
      window.dispatchEvent(new Event(scraperNotificationsChanged));
      onReset();
      toast.success(scope === "leads" ? "Lead pool and mailer runs reset." : "Scraper batch reset.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reset the batch.");
    } finally {
      setFlushing(false);
      setConfirmation(undefined);
    }
  }

  return (
    <>
      <Button type="button" variant={scope === "leads" ? "destructive" : "outline"} disabled={!allowed || loading} className="relative w-22 shrink-0"
        aria-label="Reset" aria-busy={loading} onClick={() => void prepare()}>
        <span className={loading ? "invisible" : undefined}>Reset</span>
        {loading && <Spinner className="absolute" aria-hidden="true" />}
      </Button>
      {confirmation && <ConfirmationDialog
        open
        onOpenChange={(open) => { if (!open) setConfirmation(undefined); }}
        title={scope === "leads" ? "Reset the lead pool?" : "Reset scraper data?"}
        description={scope === "leads"
          ? "This clears the lead pool, scraper batch and reviews, bulk mail run data, and scraper and BMailer notifications."
          : "This clears the scraper batch, its pending reviews, and scraper notifications. Leads in the pool are kept."}
        confirmLabel={seconds ? `Reset (${seconds}s)` : "Reset"}
        confirmVariant="destructive"
        confirmDisabled={!allowed || seconds > 0}
        pending={flushing}
        onConfirm={() => void flush()}
      />}
    </>
  );
}
