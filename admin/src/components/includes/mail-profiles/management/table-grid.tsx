import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/utils";
import { LuEye, LuPencil as PencilIcon, LuTrash2 as TrashIcon } from "react-icons/lu";
import type { ManagementRow, ManagementTab } from "./types";

interface TableGridProps {
  tab: ManagementTab;
  rows: ManagementRow[];
  pageSize: number;
  startIndex: number;
  selected: ReadonlySet<string>;
  onSelectRow: (id: string, checked: boolean) => void;
  onSelectPage: (checked: boolean) => void;
  onDelete: (row: ManagementRow) => void;
  onPreview: (row: ManagementRow) => void;
  onEdit?: (row: ManagementRow) => void;
}

const cellClass = "px-4 py-2 text-start sm:px-6";

export default function TableGrid({
  tab,
  rows,
  pageSize,
  startIndex,
  selected,
  onSelectRow,
  onSelectPage,
  onDelete,
  onPreview,
  onEdit,
}: TableGridProps) {
  const editable = Boolean(tab.addLabel);
  const columnCount = 2 + Number(Boolean(tab.detailHeader)) + Number(editable);
  const selectedOnPage = rows.filter((row) => selected.has(row.id)).length;

  return (
    <div
      className="overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label={`${tab.label} table`}
    >
      <Table>
        <TableHeader className="text-xs text-gray-500 dark:text-gray-400 [&_th]:font-medium">
          <TableRow className="h-11 border-b border-gray-100 dark:border-gray-800">
            <TableCell
              isHeader
              scope="col"
              className={cn(cellClass, "w-14 whitespace-nowrap")}
            >
              {editable ? (
                <Checkbox
                  aria-label="Select all rows on this page"
                  checked={rows.length > 0 && selectedOnPage === rows.length}
                  indeterminate={
                    selectedOnPage > 0 && selectedOnPage < rows.length
                  }
                  disabled={!rows.length}
                  onCheckedChange={onSelectPage}
                />
              ) : (
                "S. No."
              )}
            </TableCell>
            <TableCell isHeader scope="col" className={cellClass}>
              {tab.nameHeader}
            </TableCell>
            {tab.detailHeader && (
              <TableCell isHeader scope="col" className={cellClass}>
                {tab.detailHeader}
              </TableCell>
            )}
            {editable && (
              <TableCell
                isHeader
                scope="col"
                className="w-36 px-4 py-2 text-end sm:px-6"
              >
                Actions
              </TableCell>
            )}
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 text-sm text-gray-700 dark:divide-gray-800 dark:text-gray-300">
          {rows.map((row, index) => (
            <TableRow
              key={row.id}
              className={cn(
                "h-15 transition-colors hover:bg-gray-50 dark:hover:bg-white/3",
                selected.has(row.id) && "bg-brand-50 dark:bg-brand-500/10",
              )}
            >
              <TableCell className={cn(cellClass, "tabular-nums")}>
                {editable ? (
                  <Checkbox
                    aria-label={`Select ${row.name}`}
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => onSelectRow(row.id, checked)}
                  />
                ) : (
                  startIndex + index + 1
                )}
              </TableCell>
              <TableCell
                className={cn(
                  cellClass,
                  "font-medium wrap-anywhere text-gray-800 dark:text-white/90",
                )}
              >
                {row.name}
              </TableCell>
              {tab.detailHeader && (
                <TableCell className={cn(cellClass, "wrap-anywhere")}>
                  {typeof row.detail === "string" ||
                  typeof row.detail === "number"
                    ? row.detail
                    : row.detail?.join(", ")}
                </TableCell>
              )}
              {editable && (
                <TableCell className={cellClass}>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="iconOnly"
                      size="icon-xs"
                      aria-label={`Preview ${row.name}`}
                      title="Gmail preview"
                      onClick={() => onPreview(row)}
                    >
                      <LuEye className="size-5 text-brand-500 dark:text-brand-400" />
                    </Button>
                    <Button
                      variant="iconOnly"
                      size="icon-xs"
                      aria-label={`Edit ${row.name}`}
                      disabled={!onEdit}
                      onClick={() => onEdit?.(row)}
                    >
                      <PencilIcon className="size-5 text-amber-500 dark:text-amber-400" />
                    </Button>
                    <Button
                      variant="iconOnly"
                      size="icon-xs"
                      aria-label={`Delete ${row.name}`}
                      onClick={() => onDelete(row)}
                    >
                      <TrashIcon className="size-5 text-red-600 dark:text-red-400" />
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
          {Array.from({ length: pageSize - rows.length }, (_, index) =>
            !rows.length && index === 0 ? (
              <TableRow key="empty" className="h-15">
                <TableCell colSpan={columnCount} className="px-4 text-center">
                  No entries to display.
                </TableCell>
              </TableRow>
            ) : (
              <TableRow
                key={`placeholder-${index}`}
                className="h-15"
                aria-hidden="true"
              >
                {Array.from({ length: columnCount }, (_, column) => (
                  <TableCell key={column} className={cellClass} />
                ))}
              </TableRow>
            ),
          )}
        </TableBody>
      </Table>
    </div>
  );
}
