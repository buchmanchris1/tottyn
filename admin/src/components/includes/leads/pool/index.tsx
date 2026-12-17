"use client";

import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import PageUnavailable from "@/components/common/page-unavailable";
import { tsdrCaseUrl } from "@/utils/tsdr-case-url";
import TablePagination from "@/components/common/table-pagination";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { GrDocumentOutlook } from "react-icons/gr";
import { IoApps, IoFlame, IoGlobe, IoLogoYahoo, IoMail, IoWifi } from "react-icons/io5";
import { SiGmail, SiIcloud, SiProtonmail } from "react-icons/si";
import { useScraperFeed } from "@/utils/scraper-client";
import LeadsSkeleton from "./leads-skeleton";
import type { Lead } from "./types";
import ResetScraperButton from "@/components/common/reset-scraper-button";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { scraperRequest } from "@/utils/scraper-client";
import { readLeadRows, type ImportedLead } from "@/components/includes/scraper/workbook";
import toast from "react-hot-toast";
import { useRef } from "react";
import { Spinner } from "@/components/ui/spinner";

const features = tableFeatures({});
const pageSize = 10;
const emptyLeads: Lead[] = [];
const providers = [
  { value: "all", label: "All", Icon: IoApps, color: "text-gray-600 dark:text-gray-300" },
  { value: "gmail", label: "Gmail", Icon: SiGmail, color: "text-red-600 dark:text-red-400" },
  { value: "outlook", label: "Outlook", Icon: GrDocumentOutlook, color: "text-blue-600 dark:text-blue-400" },
  { value: "hotmail", label: "Hotmail", Icon: IoFlame, color: "text-orange-600 dark:text-orange-400" },
  { value: "yahoo", label: "Yahoo", Icon: IoLogoYahoo, color: "text-purple-700 dark:text-purple-400" },
  { value: "icloud", label: "iCloud", Icon: SiIcloud, color: "text-sky-600 dark:text-sky-400" },
  { value: "aol", label: "AOL", Icon: null, color: "text-gray-900 dark:text-gray-100" },
  { value: "proton", label: "Proton", Icon: SiProtonmail, color: "text-violet-600 dark:text-violet-400" },
  { value: "isp_email", label: "ISP Email", Icon: IoWifi, color: "text-gray-600 dark:text-gray-300" },
  { value: "custom_domain", label: "Custom Domain", Icon: IoGlobe, color: "text-gray-600 dark:text-gray-300" },
  { value: "other", label: "Other", Icon: IoMail, color: "text-gray-600 dark:text-gray-300" },
] as const;
type Provider = (typeof providers)[number]["value"];

function ProviderLabel({ provider: { label, Icon, color } }: { provider: (typeof providers)[number] }) {
  return (
    <>
      <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center ${color}`}>
        {Icon ? <Icon className="size-4 text-current!" /> : <span className="text-xs font-extrabold tracking-tighter">Aol.</span>}
      </span>
      <span className="truncate">{label}</span>
    </>
  );
}
const columnHelper = createColumnHelper<typeof features, Lead>();
const fields = [
  { key: "serialNumber", label: "Serial Number" },
  { key: "correspondentName", label: "Correspondent Name" },
  { key: "correspondentEmail", label: "Correspondent Email" },
  { key: "correspondentPhone", label: "Correspondent Phone" },
  { key: "correspondentAddress", label: "Correspondent Address" },
] as const;
const columns = columnHelper.columns(
  fields.map(({ key }) => columnHelper.accessor(key, {})),
);

export default function LeadsPool() {
  const { data, unavailable, reconnect } = useScraperFeed<{ leads: Lead[]; canFlush: boolean }>("leads");
  const [provider, setProvider] = useState<Provider>("all");
  const selectedProvider = providers.find(({ value }) => value === provider) ?? providers[0];
  const leads = data?.leads ?? emptyLeads;
  const filtered = useMemo(() => provider === "all" ? leads : leads.filter((lead) =>
    lead.emailProviders?.includes(provider) ?? lead.emailProvider === provider), [leads, provider]);
  const table = useTable({
    features,
    columns,
    data: filtered,
    getRowId: (lead) => lead.serialNumber,
  });
  const rows = table.getRowModel().rows;
  const [page, setPage] = useState(0);
  const uploadInput = useRef<HTMLInputElement>(null);
  const [importDraft, setImportDraft] = useState<{ fileName: string; leads: ImportedLead[] }>();
  const [uploading, setUploading] = useState(false);

  async function selectWorkbook(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error("Choose an .xlsx workbook.");
      const imported = await readLeadRows(file);
      setImportDraft({ fileName: file.name, leads: imported });
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : "Could not read this workbook.");
    } finally {
      setUploading(false);
      if (uploadInput.current) uploadInput.current.value = "";
    }
  }

  async function confirmImport() {
    if (!importDraft) return;
    setUploading(true);
    try {
      const result = await scraperRequest<{ added: number }>("leads", "POST", { leads: importDraft.leads });
      toast.success(`${result.added} ${result.added === 1 ? "lead" : "leads"} added to the pool.`);
      setImportDraft(undefined);
      setProvider("all");
      setPage(0);
      reconnect();
    } catch (failure) {
      toast.error((failure as Error).message);
    } finally {
      setUploading(false);
    }
  }
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const pageRows = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  if (unavailable) return <PageUnavailable page="Leads" onRetry={reconnect} />;

  return (
    <div>
      <PageBreadcrumb pageTitle="Leads" />
      {!data ? <LeadsSkeleton /> : (
    <ComponentCard
      title={
        <>
          Leads Pool
          <span className="ms-2 inline-flex min-w-5 -translate-y-1 items-center justify-center rounded-full bg-orange-400 px-1.5 text-xs font-semibold text-gray-950 tabular-nums ring-2 ring-orange-400/20 dark:bg-orange-400 dark:ring-orange-400/30">
            {rows.length.toLocaleString()}
            <span className="sr-only"> matching leads</span>
          </span>
        </>
      }
      variant="seamless"
      action={<div className="flex flex-wrap items-center gap-3">
        <input ref={uploadInput} type="file" accept=".xlsx" className="hidden" aria-label="Choose Excel workbook"
          onChange={(event) => void selectWorkbook(event.currentTarget.files?.[0])} />
        <Button type="button" variant="black" disabled={uploading} className="relative w-22 shrink-0" aria-busy={uploading}
          onClick={() => uploadInput.current?.click()}>
          <span className={uploading ? "invisible" : undefined}>Upload</span>
          {uploading && <Spinner className="absolute" aria-hidden="true" />}
        </Button>
        <Select value={provider} onValueChange={(value) => {
          if (value) { setProvider(value); setPage(0); }
        }}>
          <SelectTrigger aria-label="Filter by email provider" className="w-40 data-[size=default]:h-10">
            <SelectValue><ProviderLabel provider={selectedProvider} /></SelectValue>
          </SelectTrigger>
          <SelectContent className="min-w-44">
            {providers.map((option) => (
              <SelectItem key={option.value} value={option.value} aria-label={option.label}
                className="[&_[data-slot=select-item-indicator]_path]:[stroke-width:42]">
                <ProviderLabel provider={option} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ResetScraperButton scope="leads" allowed={!unavailable}
          onReset={() => { setProvider("all"); setPage(0); reconnect(); }} />
      </div>}
    >
      <div className="-mx-5 -mb-5 overflow-hidden rounded-b-2xl border-t border-gray-100 sm:-mx-6 sm:-mb-6 dark:border-gray-800">
        <div
          className="no-scrollbar overflow-x-auto"
          role="region"
          aria-label="Leads Pool table"
          tabIndex={0}
        >
          <Table className="xl:table-fixed">
            <TableHeader className="text-xs text-gray-500 dark:text-gray-400 [&_th]:font-medium">
              <TableRow className="h-11 border-b border-gray-100 dark:border-gray-800">
                {fields.map(({ key, label }) => (
                  <TableCell
                    key={key}
                    isHeader
                    scope="col"
                    className={`px-4 text-start whitespace-nowrap sm:px-6 xl:px-3 xl:whitespace-normal ${key === "correspondentAddress" ? "w-64" : ""}`}
                  >
                    {label}
                  </TableCell>
                ))}
                <TableCell
                  isHeader
                  scope="col"
                  className="px-4 text-end sm:px-6 xl:w-40 xl:px-3"
                >
                  Actions
                </TableCell>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-gray-100 text-sm text-gray-700 dark:divide-gray-800 dark:text-gray-300">
              {pageRows.map(({ id, original: lead }) => (
                <TableRow
                  key={id}
                  className="h-15 transition-colors hover:bg-gray-50 dark:hover:bg-white/3"
                >
                  {fields.map(({ key }) => (
                    <TableCell
                      key={key}
                      className="px-4 py-2 whitespace-nowrap sm:px-6 xl:px-3 xl:whitespace-normal xl:wrap-anywhere"
                    >
                      {key === "correspondentEmail" ? (
                        (lead.correspondentEmails?.length ? lead.correspondentEmails : [lead.correspondentEmail])
                          .map((email) => (
                            <span key={email} className="block wrap-anywhere">
                              {email || "—"}
                              <span className="block text-xs text-gray-500 dark:text-gray-400">
                                {lead.source === "excel_upload" ? "Imported" : lead.source === "public_record" ? "Public record" : lead.source === "manual_review" ? "Manual review" : "Unknown source"}
                                {" · "}
                                {lead.serverEligibility?.[email] === "eligible" ? "Server authorization recorded" :
                                  lead.serverEligibility?.[email] === "suppressed" ? "Suppressed" : "No server authorization"}
                              </span>
                            </span>
                          ))
                      ) : key === "correspondentAddress" && lead[key] ? (
                        <span className="line-clamp-2 w-56 max-w-full wrap-anywhere whitespace-normal xl:w-auto" title={lead[key]}>
                          {lead[key]}
                        </span>
                      ) : (lead[key] ?? "—")}
                    </TableCell>
                  ))}
                  <TableCell className="px-4 py-2 text-end sm:px-6 xl:px-3">
                    {lead.source !== "excel_upload" && <Button nativeButton={false} variant="outline" size="sm" render={
                      <a href={tsdrCaseUrl(lead.serialNumber)} target="_blank" rel="noopener noreferrer" />
                    }>View Details</Button>}
                  </TableCell>
                </TableRow>
              ))}
              {!rows.length && (
                <TableRow>
                  <TableCell
                    colSpan={fields.length + 1}
                    className="h-15 px-4 text-center"
                  >
                    {provider === "all" ? "No verified leads in the pool yet." : "No leads for this provider."}
                  </TableCell>
                </TableRow>
              )}
              {Array.from(
                { length: pageSize - Math.max(1, pageRows.length) },
                (_, index) => (
                  <TableRow key={index} aria-hidden="true" className="h-15">
                    <TableCell colSpan={fields.length + 1} />
                  </TableRow>
                ),
              )}
            </TableBody>
          </Table>
        </div>
        <TablePagination
          page={currentPage}
          pageSize={pageSize}
          total={rows.length}
          onPageChange={setPage}
        />
      </div>
    </ComponentCard>
      )}
      <ConfirmationDialog open={!!importDraft} onOpenChange={(open) => { if (!open && !uploading) setImportDraft(undefined); }}
        title="Add leads?"
        description={importDraft ? `Import ${importDraft.leads.length} leads from ${importDraft.fileName}, skipping existing serial numbers.` : ""}
        confirmLabel="Add" confirmVariant="default" onConfirm={() => void confirmImport()} pending={uploading} />
    </div>
  );
}
