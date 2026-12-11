"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IoWarningOutline as AlertIcon } from "react-icons/io5";

interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "default" | "destructive";
  onConfirm: () => void;
  pending?: boolean;
  confirmDisabled?: boolean;
  preparing?: boolean;
}

export default function ConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  confirmVariant = "destructive",
  onConfirm,
  pending = false,
  confirmDisabled = false,
  preparing = false,
}: ConfirmationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) onOpenChange(next); }}>
      <DialogContent showCloseButton={false}>
        <div className="flex items-center gap-4">
          <span
            className={
              confirmVariant === "destructive"
                ? "flex size-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400"
                : "flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
            }
          >
            <AlertIcon aria-hidden="true" className="size-5" />
          </span>
          <DialogHeader className="min-w-0">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
        </div>
        <DialogFooter variant="form" className="*:w-full sm:*:w-40">
          <DialogClose render={<Button variant="outline" disabled={pending}>Cancel</Button>} />
          <Button variant={confirmVariant} onClick={onConfirm} disabled={pending || preparing || confirmDisabled}
            aria-busy={pending || preparing} aria-label={pending || preparing ? confirmLabel : undefined} className="relative">
            <span className={pending || preparing ? "invisible" : undefined}>{confirmLabel}</span>
            {(pending || preparing) && <Spinner className="absolute" aria-hidden="true" />}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
