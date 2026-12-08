"use client";

import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { useState } from "react";

import DatabaseCard from "./database-card";

export default function DeveloperSettings() {
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [status, setStatus] = useState("");

  return (
    <>
      <DatabaseCard
        status={status}
        onFlush={() => {
          setStatus("");
          setConfirmationOpen(true);
        }}
      />
      {confirmationOpen && (
        <ConfirmationDialog
          open
          onOpenChange={setConfirmationOpen}
          title="Flush database?"
          description="This previews the flush action. Application data will stay in place."
          confirmLabel="Confirm Flush"
          onConfirm={() => {
            setStatus("Flush preview complete. No database is connected.");
            setConfirmationOpen(false);
          }}
        />
      )}
    </>
  );
}
