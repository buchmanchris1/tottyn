"use client";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import toast from "react-hot-toast";
import { IoCopy, IoEye, IoEyeOff } from "react-icons/io5";

import PasswordDialog from "./password-dialog";

interface PreviewPasswordCellProps {
  sample: string;
  label: string;
}

export default function PreviewPasswordCell({
  sample,
  label,
}: PreviewPasswordCellProps) {
  const [confirming, setConfirming] = useState(false);
  const [revealed, setRevealed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(sample);
      toast.success(`Sample ${label} copied.`);
    } catch {
      toast.error(`Could not copy the sample ${label}.`);
    }
  }

  return (
    <div className="flex items-center gap-0.5 whitespace-nowrap">
      {revealed ? (
        <span>{sample}</span>
      ) : (
        <span
          className="translate-y-0.5 leading-none"
          aria-label="Password hidden"
        >
          ********
        </span>
      )}
      <Button
        type="button"
        variant="iconOnly"
        size="icon-xs"
        className="size-6 p-0"
        aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
        onClick={() => {
          if (revealed) setRevealed(false);
          else setConfirming(true);
        }}
      >
        {revealed ? (
          <IoEyeOff className="size-4" />
        ) : (
          <IoEye className="size-4" />
        )}
      </Button>
      {revealed && (
        <Button
          type="button"
          variant="iconOnly"
          size="icon-xs"
          className="size-6 p-0"
          aria-label={`Copy ${label}`}
          title={`Copy ${label}`}
          onClick={copy}
        >
          <IoCopy className="size-4" />
        </Button>
      )}
      {confirming && (
        <PasswordDialog
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            setRevealed(true);
          }}
        />
      )}
    </div>
  );
}
