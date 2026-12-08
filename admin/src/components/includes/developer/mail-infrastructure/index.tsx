"use client";

import ConfirmationDialog from "@/components/common/confirmation-dialog";
import PreviewPasswordCell from "@/components/common/record-management/preview-password-cell";
import RecordDialog from "@/components/common/record-management/record-dialog";
import SettingsTable from "@/components/common/record-management/settings-table";
import type { SettingsRecord } from "@/components/common/record-management/types";
import { Button } from "@/components/ui/button";
import { IoFlask } from "react-icons/io5";
import { useState } from "react";
import { smtpSettings } from "./data";

export default function SmtpAccounts() {
  const [rows, setRows] = useState(smtpSettings.rows);
  const [editor, setEditor] = useState<{ record?: SettingsRecord }>();
  const [pendingDelete, setPendingDelete] = useState<SettingsRecord>();
  const [tested, setTested] = useState<Record<string, string>>({});
  const section = { ...smtpSettings, rows };

  function save(record: SettingsRecord) {
    setTested((current) => {
      const next = { ...current };
      delete next[record.id];
      return next;
    });
    setRows((current) =>
      current.some((row) => row.id === record.id)
        ? current.map((row) => (row.id === record.id ? record : row))
        : [...current, record],
    );
    setEditor(undefined);
  }

  return (
    <>
      <SettingsTable
        extraColumns={[
          {
            label: "Password",
            render: () => (
              <PreviewPasswordCell
                sample="sample-smtp-password"
                label="SMTP password"
              />
            ),
          },
          {
            label: "Status",
            render: (row) => tested[row.id] ?? "Not tested",
          },
        ]}
        renderExtraAction={(row) => (
          <Button
            variant="outline"
            size="icon-xs"
            aria-label={`Test SMTP authentication for ${row.name}`}
            title="Test SMTP authentication (mock)"
            onClick={() =>
              setTested((current) => ({
                ...current,
                [row.id]: row.passwordConfigured
                  ? "Passed (mock)"
                  : "Failed (mock)",
              }))
            }
          >
            <IoFlask className="size-5 text-purple-600 dark:text-purple-400" />
          </Button>
        )}
        section={section}
        onEdit={(record) => setEditor({ record })}
        onDelete={setPendingDelete}
      />
      {editor && (
        <RecordDialog
          section={section}
          record={editor.record}
          onClose={() => setEditor(undefined)}
          onSave={save}
        />
      )}
      {pendingDelete && (
        <ConfirmationDialog
          open
          onOpenChange={(open) => {
            if (!open) setPendingDelete(undefined);
          }}
          title={`Delete "${pendingDelete.name}"?`}
          description="This removes the account from the current preview."
          confirmLabel="Confirm Delete"
          onConfirm={() => {
            setRows((current) =>
              current.filter((row) => row.id !== pendingDelete.id),
            );
            setPendingDelete(undefined);
          }}
        />
      )}
    </>
  );
}
