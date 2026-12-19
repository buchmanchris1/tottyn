"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Button, TextButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { mailboxRequest } from "./data";
import type { ServerApi } from "./server-apis";

type Scope = {
  id: string;
  from: string;
  name: string;
  to: string;
  fingerprint: string;
};
type History = {
  id: string;
  providerId: string | null;
  state: string;
  acceptedAt: string | null;
  createdAt: string;
  problem: string | null;
  events: { state: string; at: string }[];
};
type Options = { scopes: Scope[]; history: History[]; blocked: string | null };
const label = (state: string) =>
  ({
    uncertain: "Needs review",
    queued: "Queued",
    processing: "Processing",
    accepted: "Local Postfix accepted",
    delivered: "Delivered to destination SMTP server",
    failed: "Failed",
    bounced: "Bounced",
    cancelled: "Cancelled",
  })[state] ?? "Needs review";

export default function ServerTests({
  server,
  reload,
}: {
  server: ServerApi;
  reload?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Options>();
  const [failed, setFailed] = useState(false);
  const [version, load] = useState(0);
  const [selected, select] = useState("");
  const [key, confirm] = useState("");
  const [sending, setSending] = useState(false);
  const [checking, check] = useState<string[]>([]);
  const path = "/server/" + server.id + "/tests";
  const scope = data?.scopes.find((s) => s.id === selected);
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    void mailboxRequest<Options>(path, "GET", undefined, c.signal)
      .then((d) => {
        if (!c.signal.aborted) {
          setData(d);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) setFailed(true);
      });
    return () => c.abort();
  }, [open, path, version]);
  function refresh() {
    setFailed(false);
    load((n) => n + 1);
  }
  async function submit() {
    if (!scope || !key || sending) return;
    setSending(true);
    try {
      const result = await mailboxRequest<History>(path, "POST", {
        key,
        scope: scope.id,
        fingerprint: scope.fingerprint,
        confirmed: true,
      });
      if (result.providerId) toast.success("Test accepted by BMailer.");
      else toast.error(result.problem ?? "Needs review. Do not resend.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Check test history before sending again.",
      );
    } finally {
      setSending(false);
      confirm("");
      select("");
      setData(undefined);
      refresh();
      reload?.();
    }
  }
  async function sync(id: string) {
    check((ids) => [...ids, id]);
    try {
      await mailboxRequest(path + "/" + id + "/refresh", "POST");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Refresh failed.");
    } finally {
      check((ids) => ids.filter((x) => x !== id));
      refresh();
      reload?.();
    }
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setData(undefined);
          select("");
          setFailed(false);
          setOpen(true);
        }}
      >
        Test message
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!sending && !key) setOpen(v);
        }}
      >
        <FormDialogContent title={"Test message · " + server.name}>
          <div className="mt-4 space-y-4 text-sm text-gray-700 dark:text-gray-300">
            <p className="wrap-anywhere">
              {server.origin} · Revision {server.revision}
              <br />
              {server.id}
            </p>
            {failed ? (
              <div>
                Test history is unavailable.{" "}
                <Button onClick={refresh} variant="outline">
                  Retry
                </Button>
              </div>
            ) : !data ? (
              <Spinner />
            ) : (
              <>
                <p>{data.blocked ?? "Ready for authorized test"}</p>
                <Select
                  value={selected || null}
                  onValueChange={(v) => select(v ?? "")}
                  disabled={!!data.blocked || !!key}
                >
                  <SelectTrigger aria-label="Verified sender and authorized test recipient">
                    <SelectValue placeholder="Select sender and recipient">
                      {scope ? scope.from + " → " + scope.to : undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {data.scopes.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.from} → {s.to}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" disabled={!!key} onClick={refresh}>
                    Reload
                  </Button>
                  <Button
                    disabled={!scope || !!data.blocked || !!key}
                    onClick={() => confirm(crypto.randomUUID())}
                  >
                    Review test
                  </Button>
                </div>
                <h4 className="font-semibold">Recent tests</h4>
                {!data.history.length && <p>No tests recorded.</p>}
                {data.history.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2 border-t border-gray-200 pt-3 wrap-anywhere dark:border-gray-800"
                  >
                    <p>
                      {item.acceptedAt && "Test accepted · "}
                      {label(item.state)}
                    </p>
                    {item.problem && <p>{item.problem}</p>}
                    <details>
                      <summary className="cursor-pointer">
                        {new Date(item.createdAt).toLocaleString()}
                      </summary>
                      <p>Request · {item.id}</p>
                      <p>Provider · {item.providerId ?? "Unknown"}</p>
                      {item.events.map((e) => (
                        <p key={e.at + e.state}>
                          {new Date(e.at).toLocaleString()} · {label(e.state)}
                        </p>
                      ))}
                    </details>
                    {item.providerId &&
                      ["queued", "processing", "accepted"].includes(
                        item.state,
                      ) && (
                        <TextButton
                          variant="outline"
                          size="sm"
                          pending={checking.includes(item.id)}
                          onClick={() => void sync(item.id)}
                        >
                          Refresh
                        </TextButton>
                      )}
                  </div>
                ))}
              </>
            )}
          </div>
        </FormDialogContent>
      </Dialog>
      {scope && key && (
        <ConfirmationDialog
          open
          title="Send one test message?"
          description={`Send “${scope.name} integration test” from ${scope.from} to ${scope.to} through ${server.name}?`}
          confirmLabel="Send test"
          confirmVariant="default"
          pending={sending}
          onConfirm={() => void submit()}
          onOpenChange={(v) => {
            if (!v) confirm("");
          }}
        />
      )}
    </>
  );
}
