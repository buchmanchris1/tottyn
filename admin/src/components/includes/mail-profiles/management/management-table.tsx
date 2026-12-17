"use client";

import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useState, type Dispatch, type SetStateAction } from "react";
import TableGrid from "./table-grid";
import TablePagination from "@/components/common/table-pagination";
import type { ManagementRow, ManagementTab } from "./types";

const pageSize = 10;
const features = tableFeatures({});
const columnHelper = createColumnHelper<typeof features, ManagementRow>();
const columns = columnHelper.columns([
  columnHelper.accessor("name", {}),
  columnHelper.accessor("detail", {}),
]);

interface ManagementTableProps {
  tab: ManagementTab;
  selected: ReadonlySet<string>;
  onSelectionChange: Dispatch<SetStateAction<Set<string>>>;
  onDelete: (row: ManagementRow) => void;
  onPreview: (row: ManagementRow) => void;
  onEdit?: (row: ManagementRow) => void;
}

export default function ManagementTable({
  tab,
  selected,
  onSelectionChange,
  onDelete,
  onPreview,
  onEdit,
}: ManagementTableProps) {
  const [page, setPage] = useState(0);
  const table = useTable({
    features,
    data: tab.rows,
    columns,
    getRowId: (row) => row.id,
  });
  const rows = table.getRowModel().rows;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const startIndex = currentPage * pageSize;
  const pageRows = rows
    .slice(startIndex, startIndex + pageSize)
    .map((row) => row.original);

  const updateSelection = (ids: string[], checked: boolean) => {
    onSelectionChange((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  return (
    <div className="-mx-5 -mb-5 overflow-hidden rounded-b-2xl border-t border-gray-100 sm:-mx-6 sm:-mb-6 dark:border-gray-800">
      <TableGrid
        tab={tab}
        rows={pageRows}
        pageSize={pageSize}
        startIndex={startIndex}
        selected={selected}
        onSelectRow={(id, checked) => updateSelection([id], checked)}
        onSelectPage={(checked) =>
          updateSelection(
            pageRows.map((row) => row.id),
            checked,
          )
        }
        onDelete={onDelete}
        onPreview={onPreview}
        onEdit={onEdit}
      />
      <TablePagination
        page={currentPage}
        total={rows.length}
        pageSize={pageSize}
        onPageChange={setPage}
      />
    </div>
  );
}
