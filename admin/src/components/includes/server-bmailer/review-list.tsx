"use client";

import { usePendingActions } from "@/hooks/use-pending-actions";

import { useState } from "react";
import { IoRefresh } from "react-icons/io5";
import { LuTrash2 } from "react-icons/lu";
import TablePagination from "@/components/common/table-pagination";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type ReviewRecord = {
  id: string;
  serialNumber: string;
  recipient: string;
  message: string | null;
};

const pageSize = 10;

export default function BmailerReviewList({
  records,
  onAction,
}: {
  records: ReviewRecord[];
  onAction: (id: string, action: "retry" | "delete") => Promise<boolean>;
}) {
  const [page, setPage] = useState(0);
  const { pending, markPending } = usePendingActions<"retry" | "delete">();
  const visiblePage = Math.min(page, Math.max(0, Math.ceil(records.length / pageSize) - 1));
  const pageRows = records.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize);

  async function handle(id: string, action: "retry" | "delete", row: HTMLLIElement | null) {
    markPending(id, action);
    try {
      const succeeded = await onAction(id, action);
      if (succeeded && row && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await row.animate(
          [{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: "translateX(12px)" }],
          { duration: 160, easing: "ease-in", fill: "forwards" },
        ).finished.catch(() => {});
      }
    } finally {
      markPending(id);
    }
  }

  return (
    <details className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
      <summary className="cursor-pointer px-5 py-4 font-medium text-gray-800 sm:px-6 dark:text-white/90">
        Records requiring review ({records.length})
      </summary>
      {records.length ? (
        <>
          <ul key={visiblePage} className="divide-y divide-gray-100 border-t border-gray-100 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200 dark:divide-gray-800 dark:border-gray-800">
            {pageRows.map((record) => (
              <li key={record.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm sm:px-6">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800 dark:text-white/90">{record.serialNumber}</p>
                  <p className="mt-1 text-gray-600 dark:text-gray-400">{record.message || "Delivery failed"}</p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{record.recipient}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button type="button" variant="outline" size="icon-sm" title="Retry email" aria-label={`Retry email to ${record.recipient}`} aria-busy={pending.get(record.id) === "retry"} disabled={pending.has(record.id)} onClick={(event) => void handle(record.id, "retry", event.currentTarget.closest("li"))}>
                    {pending.get(record.id) === "retry" ? <Spinner aria-hidden="true" /> : <IoRefresh className="size-4" aria-hidden="true" />}
                  </Button>
                  <Button type="button" variant="iconOnly" size="icon-sm" className="text-red-600 dark:text-red-400" title="Remove lead" aria-label={`Remove lead ${record.serialNumber}`} aria-busy={pending.get(record.id) === "delete"} disabled={pending.has(record.id)} onClick={(event) => void handle(record.id, "delete", event.currentTarget.closest("li"))}>
                    {pending.get(record.id) === "delete" ? <Spinner aria-hidden="true" /> : <LuTrash2 className="size-4" aria-hidden="true" />}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <TablePagination page={visiblePage} pageSize={pageSize} total={records.length} onPageChange={setPage} />
        </>
      ) : (
        <p className="border-t border-gray-100 px-5 py-4 text-sm text-gray-500 sm:px-6 dark:border-gray-800 dark:text-gray-400">
          No records awaiting review.
        </p>
      )}
    </details>
  );
}
