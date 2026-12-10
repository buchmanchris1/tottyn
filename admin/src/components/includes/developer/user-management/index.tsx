"use client";

import ConfirmationDialog from "@/components/common/confirmation-dialog";
import RecordDialog from "@/components/common/record-management/record-dialog";
import SettingsTable from "@/components/common/record-management/settings-table";
import type { SettingsRecord } from "@/components/common/record-management/types";
import { Badge } from "@/components/ui/badge";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

import { userRequest, userSettings } from "./data";

export default function UsersCard() {
  const [rows, setRows] = useState<SettingsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [reloadKey, setReloadKey] = useState(0);
  const [editor, setEditor] = useState<{ record?: SettingsRecord }>();
  const [confirmation, setConfirmation] = useState<SettingsRecord>();
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(undefined);

    userRequest<{ users: SettingsRecord[] }>("", "GET", undefined, controller.signal)
      .then(({ users }) => setRows(users))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Could not load users.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const section = userSettings(rows);

  async function save(record: SettingsRecord, credentials: { password: string; confirmPassword: string }) {
    const editing = Boolean(editor?.record);
    const path = editing ? `/${encodeURIComponent(record.id)}` : "";
    try {
      await userRequest<{ user: SettingsRecord }>(path, editing ? "PATCH" : "POST", {
        name: record.name,
        username: record.username,
        email: record.email,
        role: record.role,
        password: credentials.password,
        confirmPassword: credentials.confirmPassword,
      });
      toast.success(editing ? "User updated." : "User added.");
      setEditor(undefined);
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the user.");
    }
  }

  async function deleteUser() {
    if (!confirmation || deleting) return;
    setDeleting(true);
    try {
      await userRequest<void>(`/${encodeURIComponent(confirmation.id)}`, "DELETE");
      toast.success("User deleted.");
      setConfirmation(undefined);
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the user.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <SettingsTable
        addButtonLabel="Add User"
        loading={loading}
        error={loadError}
        onRetry={reload}
        extraColumns={[
          {
            label: "Password",
            before: "role",
            render: (user) => user.passwordConfigured
              ? <Badge color="success" size="sm">Set</Badge>
              : <span className="text-gray-500">Not set</span>,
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
          pending={deleting}
          onOpenChange={(open) => {
            if (!open && !deleting) setConfirmation(undefined);
          }}
          title={`Delete “${confirmation.name}”?`}
          description="This permanently removes the user account and revokes its active sessions."
          confirmLabel="Delete User"
          onConfirm={deleteUser}
        />
      )}
    </>
  );
}
