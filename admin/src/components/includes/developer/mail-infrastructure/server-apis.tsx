"use client";

import { useId, useState, type FormEvent } from "react";
import Image from "next/image";
import toast from "react-hot-toast";
import { LuFlaskConical } from "react-icons/lu";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import FormDialogContent from "@/components/common/form-dialog-content";
import SettingsTable from "@/components/common/record-management/settings-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import { MailboxError, mailboxRequest } from "./data";

export type ServerApi = {
  id: string;
  name: string;
  api: string;
  status: "passed" | "failed" | null;
  message: string | null;
};

export default function ServerApis({
  servers,
  reload,
}: {
  servers?: ServerApi[];
  reload?: () => void;
}) {
  const [editor, setEditor] = useState<{ server?: ServerApi }>();
  const [remove, setRemove] = useState<ServerApi>();
  const [busy, setBusy] = useState<string>();
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const id = useId();
  const records = new Map(servers?.map((s) => [s.id, s]));
  function close() {
    setEditor(undefined);
    setInvalid({});
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy("save");
    try {
      await mailboxRequest("/server", "PUT", {
        ...Object.fromEntries(new FormData(form)),
        id: editor?.server?.id,
      });
      toast.success("Server API saved.");
      close();
      reload?.();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not save the server API.";
      const fields = error instanceof MailboxError ? error.fields : [];
      setInvalid(Object.fromEntries(fields.map((f) => [f, message])));
      if (fields.length) shakeInvalidForm(form);
      toast.error(message);
    } finally {
      setBusy(undefined);
    }
  }
  async function action(key: string, test: boolean) {
    setBusy(test ? key : "delete");
    try {
      await mailboxRequest(
        "/server/" + key + (test ? "/test" : ""),
        test ? "POST" : "DELETE",
      );
      toast.success(test ? "Server API test passed." : "Server API deleted.");
      if (!test) setRemove(undefined);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Server request failed.",
      );
    } finally {
      setBusy(undefined);
      reload?.();
    }
  }
  return (
    <>
      <SettingsTable
        loading={!servers}
        addButtonLabel="Add Server"
        section={{
          title: "Server APIs",
          item: "Server API",
          fields: [{ name: "name", label: "Name" }],
          rows: (servers ?? []).map((s) => ({
            ...s,
            email: "",
            provider: "",
            username: "",
            role: "",
          })),
        }}
        extraColumns={[
          {
            label: "Server",
            before: "name",
            render: () => (
              <Image
                src="/images/server.svg"
                alt="Server"
                width={28}
                height={28}
                className="size-7"
              />
            ),
          },
          {
            label: "API",
            render: ({ id }) => (
              <span className="block max-w-80 break-all whitespace-normal">
                {records.get(id)?.api}
              </span>
            ),
          },
          {
            label: "Status",
            render: ({ id }) => {
              const s = records.get(id);
              const testing = busy === id;
              return (
                <div>
                  <Badge
                    size="sm"
                    className="rounded-full"
                    color={
                      testing
                        ? "warning"
                        : s?.status === "passed"
                          ? "success"
                          : s?.status === "failed"
                            ? "error"
                            : "gray"
                    }
                  >
                    <span
                      aria-hidden
                      className="size-1.5 rounded-full bg-current"
                    />
                    {testing
                      ? "Testing"
                      : s?.status === "passed"
                        ? "Live"
                        : s?.status === "failed"
                          ? "Test failed"
                          : "Not tested"}
                  </Badge>
                  {!testing && s?.message && (
                    <span className="mt-1 block max-w-64 text-xs whitespace-normal text-red-600 dark:text-red-400">
                      {s.message}
                    </span>
                  )}
                </div>
              );
            },
          },
        ]}
        renderExtraAction={({ id, name }) => (
          <Button
            variant="iconOnly"
            size="icon-xs"
            disabled={!!busy}
            aria-busy={busy === id}
            aria-label={`Test ${name}`}
            title="Test server API"
            onClick={() => void action(id, true)}
          >
            {busy === id ? (
              <Spinner />
            ) : (
              <LuFlaskConical className="size-5 text-purple-600 dark:text-purple-400" />
            )}
          </Button>
        )}
        onEdit={(record) =>
          setEditor({ server: record ? records.get(record.id) : undefined })
        }
        onDelete={(record) => setRemove(records.get(record.id))}
      />
      {editor && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) close();
          }}
        >
          <FormDialogContent
            title={editor.server ? "Edit Server" : "Add Server"}
          >
            <form className="mt-4 space-y-6" noValidate onSubmit={save}>
              <div className="grid gap-4 sm:grid-cols-2">
                {(["name", "api"] as const).map((key) => (
                  <Field key={key} data-invalid={!!invalid[key]}>
                    <FieldLabel htmlFor={id + key}>
                      {key === "name" ? "Server name" : "API"}
                    </FieldLabel>
                    <Input
                      id={id + key}
                      name={key}
                      type={key === "api" ? "url" : "text"}
                      required
                      disabled={!!busy}
                      autoComplete="off"
                      defaultValue={editor.server?.[key]}
                      placeholder={
                        key === "api"
                          ? "https://mail.example.com/api"
                          : undefined
                      }
                      aria-invalid={!!invalid[key]}
                      onChange={() =>
                        setInvalid((current) => ({ ...current, [key]: "" }))
                      }
                    />
                    <FieldError>{invalid[key]}</FieldError>
                  </Field>
                ))}
              </div>
              <DialogFooter variant="form">
                <Button
                  type="button"
                  variant="outline"
                  onClick={close}
                  disabled={!!busy}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="w-full sm:w-32"
                  disabled={!!busy}
                  aria-busy={busy === "save"}
                  aria-label="Save Server"
                >
                  {busy === "save" ? <Spinner /> : "Save Server"}
                </Button>
              </DialogFooter>
            </form>
          </FormDialogContent>
        </Dialog>
      )}
      {remove && (
        <ConfirmationDialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setRemove(undefined);
          }}
          title={`Delete "${remove.name}"?`}
          description="Remove this server API permanently."
          pending={!!busy}
          confirmLabel="Delete"
          onConfirm={() => void action(remove.id, false)}
        />
      )}
    </>
  );
}
