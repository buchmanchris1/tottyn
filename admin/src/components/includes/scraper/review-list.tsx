"use client";

import { usePendingActions } from "@/hooks/use-pending-actions";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { IoCheckmarkCircle, IoCloseCircle, IoRefresh } from "react-icons/io5";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import TablePagination from "@/components/common/table-pagination";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ScraperRequestError, scraperRequest } from "@/utils/scraper-client";
import { tsdrCaseUrl } from "@/utils/tsdr-case-url";
import AcceptReviewDialog, { type ReviewContact } from "./accept-review-dialog";

export type ReviewRecord = { serialNumber: string; reason: string };

const actions = [
  { id: "accept", title: "Accept", Icon: IoCheckmarkCircle, color: "text-green-600 dark:text-green-400" },
  { id: "reject", title: "Reject", Icon: IoCloseCircle, color: "text-red-600 dark:text-red-400" },
  { id: "retry", title: "Retry lookup", Icon: IoRefresh, color: "text-brand-600 dark:text-brand-400" },
] as const;
type Action = (typeof actions)[number]["id"];
type RetryResult = { outcome: "accepted" | "rejected" | "review" | "failed"; reason: string };
const pageSize = 10;

export default function ReviewList({ batchId, records, onUpdate }: {
  batchId: string;
  records: ReviewRecord[];
  onUpdate: () => void;
}) {
  const [page, setPage] = useState(0);
  const { pending, markPending } = usePendingActions<Action>();
  const [editing, setEditing] = useState<string>();
  const [rejecting, setRejecting] = useState<{ serial: string; row: HTMLElement | null }>();
  const [draft, setDraft] = useState<Partial<ReviewContact>>();
  const preview = useRef(0);
  const acceptRow = useRef<HTMLElement | null>(null);
  const [resolved, setResolved] = useState<string[]>([]);
  const awaitingReview = records.filter(({ serialNumber }) => !resolved.includes(serialNumber));
  const visible = Math.min(page, Math.max(0, Math.ceil(awaitingReview.length / pageSize) - 1));
  const pageRows = awaitingReview.slice(visible * pageSize, (visible + 1) * pageSize);

  async function openAccept(serialNumber: string, row: HTMLElement | null) {
    const request = ++preview.current;
    acceptRow.current = row;
    setEditing(serialNumber);
    setDraft(undefined);
    try {
      const contact = await scraperRequest<Partial<ReviewContact> | RetryResult>("review", "PATCH", { batchId, serialNumber, action: "preview" });
      if ("outcome" in contact) {
        setResolved((previous) => [...previous, serialNumber]);
        if (request === preview.current) setEditing(undefined);
        onUpdate();
        toast.success(contact.reason);
      } else if (request === preview.current) setDraft(contact);
    } catch (error) {
      if (request === preview.current) {
        toast.error(error instanceof Error ? error.message : "Could not prefill the contact.");
        setDraft({});
      }
    }
  }

  async function handle(action: Action, serialNumber: string, row: HTMLElement | null, contact?: object) {
    markPending(serialNumber, action);
    try {
      const result = await scraperRequest<RetryResult | undefined>(
        "review", "PATCH", { batchId, serialNumber, action, contact },
      );
      const finished = action !== "retry" || result?.outcome === "accepted" || result?.outcome === "rejected";
      if (finished && row && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await row.animate(
          [{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: "translateX(12px)" }],
          { duration: 160, easing: "ease-in", fill: "forwards" },
        ).finished.catch(() => {});
      }
      if (finished) setResolved((previous) => [...previous, serialNumber]);
      if (action === "accept") setEditing(undefined);
      if (action === "reject") setRejecting(undefined);
      onUpdate();
      if (result?.outcome === "failed") toast.error(result.reason);
      else toast.success(result?.reason ?? (action === "accept" ? "Lead added to the pool." : "Record rejected."));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the record.");
      return error instanceof ScraperRequestError ? error.fields : [];
    } finally {
      markPending(serialNumber);
    }
    return [];
  }

  return (
    <details className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
      <summary className="cursor-pointer px-5 py-4 font-medium text-gray-800 sm:px-6 dark:text-white/90">
        Records requiring review ({awaitingReview.length})
      </summary>
      {awaitingReview.length ? (
        <>
          <ul key={visible} className="divide-y divide-gray-100 border-t border-gray-100 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200 dark:divide-gray-800 dark:border-gray-800">
            {pageRows.map(({ serialNumber, reason }) => (
              <li key={serialNumber} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm sm:px-6">
                <div className="min-w-0">
                  <a className="font-medium text-brand-600 underline underline-offset-2 dark:text-brand-400" href={tsdrCaseUrl(serialNumber)} target="_blank" rel="noopener noreferrer">
                    {serialNumber}
                  </a>
                  <p className="mt-1 text-gray-600 dark:text-gray-400">{reason}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {actions.map(({ id, title, Icon, color }) => (
                    <Button key={id} type="button" variant="outline" size="icon-sm"
                      className={color}
                      title={title}
                      aria-label={`${title} ${serialNumber}`}
                      aria-busy={pending.get(serialNumber) === id}
                      disabled={pending.has(serialNumber)}
                      onClick={(event) => {
                        const row = event.currentTarget.closest("li");
                        if (id === "accept") void openAccept(serialNumber, row);
                        else if (id === "reject") setRejecting({ serial: serialNumber, row });
                        else void handle(id, serialNumber, row);
                      }}
                    >
                      {pending.get(serialNumber) === id
                        ? <Spinner aria-hidden="true" />
                        : <Icon className="size-4" aria-hidden="true" />}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <TablePagination page={visible} pageSize={pageSize} total={awaitingReview.length} onPageChange={setPage} />
        </>
      ) : <p className="border-t border-gray-100 px-5 py-4 text-sm text-gray-500 sm:px-6 dark:border-gray-800 dark:text-gray-400">No records awaiting review.</p>}
      {rejecting && <ConfirmationDialog
        open
        onOpenChange={(open) => { if (!open) setRejecting(undefined); }}
        title="Reject lead?"
        description="Are you sure you want to delete this lead entirely?"
        confirmLabel="Reject"
        pending={pending.get(rejecting.serial) === "reject"}
        onConfirm={() => void handle("reject", rejecting.serial, rejecting.row)}
      />}
      {editing && <AcceptReviewDialog serial={editing} draft={draft} saving={pending.get(editing) === "accept"}
        onClose={() => { preview.current++; setEditing(undefined); }}
        onSave={(contact) => handle("accept", editing, acceptRow.current, contact)}
      />}
    </details>
  );
}
