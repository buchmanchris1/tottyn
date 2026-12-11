"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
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
  const [open, setOpen] = useState(false);
  const preparation = useRef(0);
  const [flushing, setFlushing] = useState(false);
  const [confirmation, setConfirmation] = useState<{ ticket: string; deadline: number }>();
  const [seconds, setSeconds] = useState(0);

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
    const request = ++preparation.current;
    setOpen(true);
    try {
      const result = await resetRequest("POST") as { ticket: string; waitMs: number };
      if (request !== preparation.current) return;
      setSeconds(Math.ceil(result.waitMs / 1000));
      setConfirmation({ ticket: result.ticket, deadline: Date.now() + result.waitMs });
    } catch (error) {
      if (request !== preparation.current) return;
      setOpen(false);
      toast.error(error instanceof Error ? error.message : "Could not prepare the reset.");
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
      setOpen(false);
      setConfirmation(undefined);
    }
  }

  return <>
    <Button type="button" variant="outline" disabled={!allowed} className="w-22 shrink-0" onClick={() => void prepare()}>
        Reset
    </Button>
    {open && <ConfirmationDialog open onOpenChange={(nextOpen) => {
        if (nextOpen) return;
        preparation.current++;
        setConfirmation(undefined);
        setOpen(false);
      }}
      title="Reset bulk mailing?"
      description="Clear bulk mailing data and notifications while preserving mailbox quotas."
      confirmLabel={seconds ? `Reset (${seconds}s)` : "Reset"} confirmVariant="destructive"
      preparing={!confirmation}
      confirmDisabled={!allowed || seconds > 0} pending={flushing} onConfirm={() => void reset()} />}
  </>;
}
