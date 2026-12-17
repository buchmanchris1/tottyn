"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import Image from "next/image";
import MetricCard from "@/components/includes/dashboard/metrics/metric-card";
import { Badge } from "@/components/ui/badge";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import PageUnavailable from "@/components/common/page-unavailable";
import ComponentCard from "@/components/common/component-card";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button, TextButton } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import Loading from "@/app/(admin)/system-operations/loading";
import { systemRequest, type Status } from "./system-operations-actions";

type Action = { service: string; enabled: boolean } | "cleanup";

const serviceIcons: Readonly<Record<string, string>> = {
  Database: "/images/database.svg",
  Redis: "/images/redis.svg",
  Backend: "/images/digitalocean.svg",
};

function apiPath(service: string) {
  if (service === "mailboxes") return "/api/mailers/mailboxes";
  if (service === "bmailers") return "/api/bmailers/server";
  return `/api/${service}`;
}

export default function SystemOperationsPage() {
  const [status, setStatus] = useState<Status>();
  const revision = useRef(0);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action>();
  const [pending, setPending] = useState(false);
  const [cleanupSeconds, setCleanupSeconds] = useState(0);

  useEffect(() => {
    if (action !== "cleanup") return;
    const deadline = Date.now() + 10_000;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCleanupSeconds(remaining);
      if (remaining === 0) window.clearInterval(timer);
    }, 200);
    return () => window.clearInterval(timer);
  }, [action]);

  async function refresh(manual = false) {
    const request = ++revision.current;
    setLoading(true);
    try {
      const snapshot = await systemRequest<Status>("GET");
      if (request === revision.current) setStatus(snapshot);
    } catch {
      if (request === revision.current) {
        if (manual) toast.error("Could not refresh system operations.");
        else setStatus(undefined);
      }
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function confirm() {
    if (!action || pending || (action === "cleanup" && cleanupSeconds > 0)) return;
    setPending(true);
    try {
      if (action === "cleanup") {
        const { removed } = await systemRequest<{ removed: number }>("DELETE");
        toast.success(`Dashboard analytics cleared. Expired sessions removed: ${removed}.`);
      } else {
        const saved = await systemRequest<Status["services"][number]>("PATCH", action);
        revision.current++;
        setLoading(false);
        setStatus((previous) => previous && ({
          ...previous,
          services: previous.services.map((service) => service.name === saved.name ? saved : service),
        }));
        toast.success(saved.enabled ? "Service enabled." : "Service paused.");
      }
      setAction(undefined);
    } catch {
      setAction(undefined);
      toast.error("Unable to confirm the result. Refresh before retrying.");
    } finally {
      setPending(false);
    }
  }

  if (loading && !status) return <Loading />;
  if (!status) return <PageUnavailable page="System Operations" onRetry={() => void refresh()} />;

  const enabling = action && action !== "cleanup" && action.enabled;

  return (
    <>
      <PageBreadcrumb pageTitle="System Operations" />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {status.health.map(({ name, healthy, latencyMs }) => (
            <MetricCard
              key={name}
              title={name}
              icon={<Image src={serviceIcons[name] ?? serviceIcons.Backend} width={24} height={24} alt="" />}
              value={healthy ? "Online" : "Unavailable"}
              badge={latencyMs !== null && <Badge color="success">{latencyMs} ms response</Badge>}
            />
          ))}
        </div>
        <ComponentCard title="API Control" variant="seamless"
          action={<TextButton variant="black" onClick={() => void refresh(true)} pending={loading}>Refresh</TextButton>}>
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <Table>
              <TableHeader><TableRow>
                <TableCell isHeader className="px-5 py-3 text-start">API</TableCell>
                <TableCell isHeader className="px-5 py-3 text-end">Access</TableCell>
              </TableRow></TableHeader>
              <TableBody>
                {status.services.map(({ name, enabled }) => (
                  <TableRow key={name} className="border-t border-gray-200 dark:border-gray-800">
                    <TableCell className="px-5 py-3">{apiPath(name)}</TableCell>
                    <TableCell className="px-5 py-3 text-end">
                        <Switch aria-label={`API access for ${name}${enabled === null ? " (status unknown)" : ""}`} checked={enabled === true}
                          disabled={enabled === null || (pending && action !== "cleanup" && action?.service === name)}
                          onCheckedChange={(checked) => setAction({ service: name, enabled: checked })} />
                    </TableCell>
                  </TableRow>
                ))}
                {["auth", "system-operations"].map((name) => (
                  <TableRow key={name} className="border-t border-gray-200 dark:border-gray-800">
                    <TableCell className="px-5 py-3">/api/{name}</TableCell>
                    <TableCell className="px-5 py-3 text-end">Required for recovery</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </ComponentCard>
        <div className="flex justify-end border-t border-gray-200 pt-6 dark:border-gray-800">
          <Button variant="destructive" disabled={pending && action === "cleanup"} onClick={() => {
            setCleanupSeconds(10);
            setAction("cleanup");
          }}>Clean Database</Button>
        </div>
      </div>
      <ConfirmationDialog open={Boolean(action)} onOpenChange={(open) => { if (!open) setAction(undefined); }}
        title={action === "cleanup" ? "Clean database?" : enabling ? "Enable API access?" : "Pause API access?"}
        description={action === "cleanup" ? "Permanently clear expired sessions and dashboard analytics."
          : action ? (enabling
            ? `Resume incoming requests to ${apiPath(action.service)}.`
            : `Return a server down response to new requests on ${apiPath(action.service)}.`) : ""}
        confirmLabel={action === "cleanup" ? (cleanupSeconds ? `Clean Database (${cleanupSeconds}s)` : "Clean Database") : enabling ? "Enable" : "Pause"}
        confirmDisabled={action === "cleanup" && cleanupSeconds > 0}
        confirmVariant={enabling ? "default" : "destructive"} pending={pending} onConfirm={confirm} />
    </>
  );
}
