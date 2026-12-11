"use client";

import ComponentCard from "@/components/common/component-card";
import TablePagination from "@/components/common/table-pagination";
import { LuPencil as PencilIcon, LuTrash2 as TrashIcon } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  IoAdd as PlusIcon,
} from "react-icons/io5";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";

import { useState, type ReactNode } from "react";
import type { SettingsField, SettingsRecord, SettingsSection } from "./types";

const features = tableFeatures({});
const columnHelper = createColumnHelper<typeof features, SettingsRecord>();
const columns = columnHelper.columns([columnHelper.accessor("name", {})]);
const pageSize = 5;

interface SettingsTableProps {
  addButtonLabel?: string;
  extraColumns?: {
    label: string;
    before?: SettingsField["name"];
    render: (record: SettingsRecord) => ReactNode;
  }[];
  renderExtraAction?: (record: SettingsRecord) => ReactNode;
  section: SettingsSection;
  onEdit?: (record?: SettingsRecord) => void;
  onDelete?: (record: SettingsRecord) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}

export default function SettingsTable({
  addButtonLabel,
  extraColumns = [],
  renderExtraAction,
  section,
  onEdit,
  onDelete,
  loading = false,
  error,
  onRetry,
}: SettingsTableProps) {
  const table = useTable({
    features,
    columns,
    data: section.rows,
    getRowId: (row) => row.id,
  });
  const rows = table.getRowModel().rows;
  const [page, setPage] = useState(0);
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / pageSize) - 1),
  );
  if (currentPage !== page) setPage(currentPage);
  const pageRows = rows.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );
  const fields = section.fields.filter(
    (
      field,
    ): field is SettingsField & {
      name: Exclude<SettingsField["name"], "password" | "confirmPassword">;
    } => field.name !== "password" && field.name !== "confirmPassword",
  );

  const displayColumns = fields
    .flatMap(({ name, label }) => [
      ...extraColumns.filter((column) => column.before === name),
      { label, render: (row: SettingsRecord) => row[name] },
    ])
    .concat(extraColumns.filter((column) => !column.before));

  return (
    <ComponentCard
      variant="seamless"
      title={section.title}
      action={onEdit ? (
        <Button variant="outline" onClick={() => onEdit()}>
          {addButtonLabel ?? <><PlusIcon className="size-5" /><span>Add {section.item}</span></>}
        </Button>
      ) : loading ? <Skeleton className="h-10 w-24" /> : undefined}
    >
      <div className="-mx-5 -mb-5 overflow-hidden rounded-b-2xl border-t border-gray-100 sm:-mx-6 sm:-mb-6 dark:border-gray-800">
        <div
          className="overflow-x-auto"
          role="region"
          aria-label={section.title}
          tabIndex={0}
        >
          <Table>
            <TableHeader className="text-xs text-gray-500 dark:text-gray-400 [&_th]:font-medium">
              <TableRow className="h-11 border-b border-gray-100 dark:border-gray-800">
                {displayColumns.map(({ label }) => (
                  <TableCell
                    key={label}
                    isHeader
                    scope="col"
                    className="px-4 text-start whitespace-nowrap sm:px-6"
                  >
                    {label}
                  </TableCell>
                ))}
                <TableCell
                  isHeader
                  scope="col"
                  className="w-40 px-4 text-end sm:px-6"
                >
                  Actions
                </TableCell>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-gray-100 text-sm text-gray-700 dark:divide-gray-800 dark:text-gray-300">
              {loading && Array.from({ length: pageSize }, (_, index) => (
                <TableRow key={`loading-${index}`} className="h-15" aria-hidden="true">
                  {Array.from({ length: displayColumns.length + 1 }, (_, cell) => (
                    <TableCell key={cell} className="px-4 py-2 sm:px-6"><Skeleton className="h-4 w-2/3" /></TableCell>
                  ))}
                </TableRow>
              ))}
              {!loading && error && (
                <TableRow>
                  <TableCell colSpan={displayColumns.length + 1} className="h-15 px-4 text-center sm:px-6">
                    <div className="flex flex-col items-center justify-center gap-2 py-4">
                      <span role="alert" className="text-red-600 dark:text-red-400">{error}</span>
                      {onRetry && <Button type="button" variant="outline" onClick={onRetry}>Retry</Button>}
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!loading && !error && pageRows.map(({ original: row }) => (
                <TableRow
                  key={row.id}
                  className="h-15 transition-colors hover:bg-gray-50 dark:hover:bg-white/3"
                >
                  {displayColumns.map(({ label, render }) => (
                    <TableCell key={label} className="px-4 py-2 sm:px-6">
                      {render(row)}
                    </TableCell>
                  ))}
                  <TableCell className="px-4 py-2 sm:px-6">
                    <div className="flex justify-end gap-2">
                      {renderExtraAction?.(row)}
                      {onEdit && <Button
                        variant="iconOnly"
                        size="icon-xs"
                        aria-label={`Edit ${row.name}`}
                        onClick={() => onEdit(row)}
                      >
                        <PencilIcon className="size-5 text-amber-500 dark:text-amber-400" />
                      </Button>}
                      {onDelete && <Button
                        variant="iconOnly"
                        size="icon-xs"
                        aria-label={`Delete ${row.name}`}
                        onClick={() => onDelete(row)}
                      >
                        <TrashIcon className="size-5 text-red-600 dark:text-red-400" />
                      </Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && !error && !rows.length && (
                <TableRow>
                  <TableCell
                    colSpan={displayColumns.length + 1}
                    className="h-15 px-4 text-center sm:px-6"
                  >
                    No entries yet.
                  </TableCell>
                </TableRow>
              )}
              {!loading && !error && Array.from(
                { length: pageSize - Math.max(1, pageRows.length) },
                (_, index) => (
                  <TableRow key={index} aria-hidden="true" className="h-15">
                    <TableCell colSpan={displayColumns.length + 1} />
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
  );
}
