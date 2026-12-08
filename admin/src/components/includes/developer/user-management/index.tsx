"use client";

import ConfirmationDialog from "@/components/common/confirmation-dialog";
import PreviewPasswordCell from "@/components/common/record-management/preview-password-cell";
import RecordDialog from "@/components/common/record-management/record-dialog";
import SettingsTable from "@/components/common/record-management/settings-table";
import type { SettingsRecord } from "@/components/common/record-management/types";
import { useState } from "react";

import { initialUsers, userSettings } from "./data";

export default function UsersCard() {
  const [rows, setRows] = useState<SettingsRecord[]>(initialUsers);
  const [editor, setEditor] = useState<{ record?: SettingsRecord }>();
  const [confirmation, setConfirmation] = useState<SettingsRecord>();
  const section = userSettings(rows);

  function save(record: SettingsRecord) {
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
            before: "role",
            render: () => (
              <PreviewPasswordCell
                sample="sample-user-password"
                label="user password"
              />
            ),
          },
        ]}
        section={section}
        onEdit={(record) => setEditor({ record })}
        onDelete={setConfirmation}
      />
      {editor && (
        <RecordDialog
          section={section}
          record={editor.record}
          onClose={() => setEditor(undefined)}
          onSave={save}
        />
      )}
      {confirmation && (
        <ConfirmationDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmation(undefined);
          }}
          title={`Delete "${confirmation.name}"?`}
          description="This removes the user from the current preview."
          confirmLabel="Confirm Delete"
          onConfirm={() => {
            setRows((current) =>
              current.filter((row) => row.id !== confirmation.id),
            );
            setConfirmation(undefined);
          }}
        />
      )}
    </>
  );
}
