"use client";

import { useEffect, useState } from "react";
import { usePendingActions } from "@/hooks/use-pending-actions";
import toast from "react-hot-toast";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { IoMail } from "react-icons/io5";
import { LuFlaskConical } from "react-icons/lu";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import PageUnavailable from "@/components/common/page-unavailable";
import SettingsTable from "@/components/common/record-management/settings-table";
import type { SettingsSection } from "@/components/common/record-management/types";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import AccountDialog from "./account-dialog";
import { mailboxRequest, type Mailbox, type MailboxData } from "./data";
import MailInfrastructureSkeleton from "./skeleton";
import SendingSettings from "./sending-settings";
import ServerApis, { type ServerApi } from "./server-apis";

type ServerSettings = MailboxData["settings"] & {
  audit: { action: string; actorId: string; serverId: string | null; changedAt: string;
    settings: MailboxData["settings"] | null }[];
};

const testing = { label: "Testing", color: "warning" } as const;
const statuses = {
  queued: testing,
  sending: testing,
  passed: { label: "Live", color: "success" },
  failed: { label: "Mailbox not working", color: "error" },
  untested: { label: "Not tested", color: "gray" },
} as const;

export default function SmtpAccounts() {
  const [data, setData] = useState<MailboxData & { servers: ServerApi[]; serverSettings: ServerSettings }>();
  const [unavailable, setUnavailable] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState<{ account?: Mailbox }>();
  const [pendingDelete, setPendingDelete] = useState<Mailbox>();
  const [deleting, setDeleting] = useState(false);
  const { pending, markPending } = usePendingActions<"test">();
  const reload = () => setRefresh((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const [snapshot, serverSettings, servers] = await Promise.all([
          mailboxRequest<MailboxData>("", "GET", undefined, controller.signal),
          mailboxRequest<ServerSettings>("/server/settings", "GET", undefined, controller.signal),
          mailboxRequest<ServerApi[]>("/server", "GET", undefined, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        if (!Array.isArray(serverSettings.audit) || !Array.isArray(servers) ||
          servers.some(server => server.reserved == null || server.remaining == null)) {
          throw new Error("Incomplete server settings.");
        }
        setData({ ...snapshot, servers, serverSettings });
        setUnavailable(false);
        if (snapshot.accounts.some(({ status }) => status === "queued" || status === "sending")) {
          timer = setTimeout(load, 4000);
        }
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [refresh]);

  async function mutate(id: string, action: "test" | "delete") {
    const test = action === "test";
    if (test) markPending(id, "test");
    else setDeleting(true);
    try {
      await mailboxRequest("/account/" + id + (test ? "/test" : ""), test ? "POST" : "DELETE");
      if (test) {
        setData((current) => current && ({
          ...current,
          accounts: current.accounts.map((account) => account.id === id
            ? { ...account, status: "queued", testMessage: null } : account),
        }));
      } else setPendingDelete(undefined);
      toast.success(test ? "Test email queued." : "SMTP account deleted.");
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the mailbox.");
    } finally {
      if (test) markPending(id);
      else setDeleting(false);
    }
  }

  if (unavailable) return <PageUnavailable page="Mail Infrastructure" onRetry={reload} />;
  if (!data) return <MailInfrastructureSkeleton />;
  const accounts = new Map(data.accounts.map((account) => [account.id, account]));
  const section: SettingsSection = {
    title: "SMTP Accounts", item: "SMTP Account",
    fields: [{name:"name",label:"Name"},{name:"email",label:"Email"}],
    rows: data.accounts.map((account) => ({ ...account, provider: /^zoho(?: mail| workplace)?$/i.test(account.provider) ? "Zoho" : account.provider, role: "" })),
  };
  return (
    <>
      <SettingsTable
        addButtonLabel="Add SMTP"
        extraColumns={[
          { label: "Provider", before: "name", render: ({ provider }) => {
            const key = provider.toLowerCase();
            if (key === "zoho") return <Image src="/images/zoho.svg" alt={provider} width={56} height={20} className="h-auto w-14" />;
            if (key === "gmail") return <Image src="/images/gmail.svg" alt={provider} width={28} height={28} className="size-7" />;
            return <IoMail role="img" aria-label={provider} className="size-8" />;
          } },
          { label: "Status", render: ({ id }) => {
            const account = accounts.get(id);
            const { label, color } = statuses[account?.status ?? "untested"];
            return <div title={account?.testMessage ?? undefined}>
              <Badge color={color} size="sm" className="rounded-full">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                {label}
              </Badge>
              {account?.testMessage && <span className="mt-1 block max-w-64 text-xs text-red-600 dark:text-red-400">{account.testMessage}</span>}
            </div>;
          } },
        ]}
        renderExtraAction={({ id, name }) => {
          const status = accounts.get(id)?.status;
          const testing = pending.has(id) || status === "queued" || status === "sending";
          return <Button variant="iconOnly" size="icon-xs" disabled={testing} aria-busy={testing}
            aria-label={`Send a test to ${name}`} title="Send a test email to this mailbox"
            onClick={() => void mutate(id, "test")}>
            {testing ? <Spinner /> : <LuFlaskConical className="size-5 text-purple-600 dark:text-purple-400" />}
          </Button>;
        }}
        section={section}
        onEdit={(record) => setEditor({ account: record ? accounts.get(record.id) : undefined })}
        onDelete={(record) => setPendingDelete(accounts.get(record.id))}
      />
      <ServerApis servers={data.servers} reload={reload} />
      <SendingSettings settings={data.settings} mailboxCount={data.accounts.length} onSaved={reload} />
      <SendingSettings server settings={data.serverSettings} mailboxCount={data.servers.length} onSaved={reload} />
      <details className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
        <summary className="cursor-pointer font-semibold">Server configuration history</summary>
        {!data.serverSettings.audit.length && <p className="mt-4">No changes recorded.</p>}
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-800">
          {data.serverSettings.audit.map((entry, index) => (
            <li key={index} className="flex flex-wrap justify-between gap-2 py-3 wrap-anywhere">
              <span className="capitalize">{entry.action} · {entry.serverId ?? "Server settings"}</span>
              {entry.settings && <span>Limit {entry.settings.dailyLimit} · Cooldown {entry.settings.cooldownMin}–{entry.settings.cooldownMax}s</span>}
              <span>Developer {entry.actorId}</span>
              <time dateTime={entry.changedAt}>{new Date(entry.changedAt).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      </details>
      {editor && <AccountDialog account={editor.account} onClose={() => setEditor(undefined)}
        onSaved={() => { setEditor(undefined); reload(); }} />}
      {pendingDelete && <ConfirmationDialog open onOpenChange={(open) => { if (!open && !deleting) setPendingDelete(undefined); }}
        title={`Delete "${pendingDelete.name}"?`} description="Remove this SMTP account permanently."
        pending={deleting} confirmLabel="Delete"
        onConfirm={() => void mutate(pendingDelete.id, "delete")} />}
    </>
  );
}
