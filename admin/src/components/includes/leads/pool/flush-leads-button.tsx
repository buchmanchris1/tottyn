"use client";

import { useEffect, useState } from "react";
import { IoTrash } from "react-icons/io5";
import toast from "react-hot-toast";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { scraperRequest } from "@/utils/scraper-client";

export default function FlushLeadsButton({ allowed, onFlushed }: {
  allowed: boolean;
  onFlushed: () => void;
}) {
  const [preparing, setPreparing] = useState(false);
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
    setPreparing(true);
    try {
      const { ticket, waitMs } = await scraperRequest<{ ticket: string; waitMs: number }>("flush", "POST");
      setSeconds(Math.ceil(waitMs / 1000));
      setConfirmation({ ticket, deadline: Date.now() + waitMs });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open flush confirmation.");
    } finally {
      setPreparing(false);
    }
  }

  async function flush() {
    if (!confirmation || !allowed || seconds || flushing) return;
    setFlushing(true);
    try {
      await scraperRequest("flush", "DELETE", { ticket: confirmation.ticket });
      onFlushed();
      toast.success("Leads Pool and scraper reset.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not flush the Leads Pool.");
    } finally {
      setFlushing(false);
      setConfirmation(undefined);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" disabled={!allowed || preparing || flushing}
        className="w-40"
        aria-busy={preparing || flushing} onClick={() => void prepare()}>
        {preparing || flushing ? <Spinner aria-hidden="true" /> : <IoTrash aria-hidden="true" />}
        Flush Lead Pool
      </Button>
      {confirmation && <ConfirmationDialog
        open
        onOpenChange={(open) => { if (!open) setConfirmation(undefined); }}
        title="Are you sure you want to flush the Leads Pool?"
        description="This permanently deletes every lead, clears the scraper batch, and removes all pending review records."
        confirmLabel={seconds ? `Flush Lead Pool (${seconds}s)` : "Flush Lead Pool"}
        confirmDisabled={!allowed || seconds > 0}
        pending={flushing}
        onConfirm={() => void flush()}
      />}
    </>
  );
}
