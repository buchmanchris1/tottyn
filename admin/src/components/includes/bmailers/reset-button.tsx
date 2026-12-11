"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { scraperNotificationsChanged } from "@/utils/scraper-client";

async function resetRequest(method: "POST" | "DELETE", body?: object) {
  const response = await fetch("/api/bmailers/mailboxes/reset", {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? "Could not reset the bulk run.");
  return data;
}

export default function BmailerResetButton({ allowed, onReset }: { allowed: boolean; onReset: () => void }) {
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
      const result = await resetRequest("POST") as { ticket: string; waitMs: number };
      setSeconds(Math.ceil(result.waitMs / 1000));
      setConfirmation({ ticket: result.ticket, deadline: Date.now() + result.waitMs });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open the reset confirmation.");
    } finally {
      setPreparing(false);
    }
  }

  async function reset() {
    if (!confirmation || !allowed || seconds || flushing) return;
    setFlushing(true);
    try {
      await resetRequest("DELETE", { ticket: confirmation.ticket });
      window.dispatchEvent(new Event(scraperNotificationsChanged));
      onReset();
      toast.success("Bulk run reset.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reset the bulk run.");
    } finally {
      setFlushing(false);
      setConfirmation(undefined);
    }
  }

  return <>
    <Button type="button" variant="outline" disabled={!allowed || loading} className="relative w-22 shrink-0"
      aria-label="Reset" aria-busy={loading} onClick={() => void prepare()}>
      <span className={loading ? "invisible" : undefined}>Reset</span>
      {loading && <Spinner className="absolute" aria-hidden="true" />}
    </Button>
    {confirmation && <ConfirmationDialog open onOpenChange={(open) => { if (!open) setConfirmation(undefined); }}
      title="Reset this bulk run?"
      description="Pause sending before resetting. This clears the bulk run results, campaign review items, and BMailer notifications. The mailbox daily quota is preserved."
      confirmLabel={seconds ? `Reset (${seconds}s)` : "Reset"} confirmVariant="destructive"
      confirmDisabled={!allowed || seconds > 0} pending={flushing} onConfirm={() => void reset()} />}
  </>;
}
