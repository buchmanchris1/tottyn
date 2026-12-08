import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import {
  IoChevronBack as ChevronLeftIcon,
  IoChevronForward as ChevronRightIcon,
} from "react-icons/io5";

interface TablePaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

function visiblePages(current: number, count: number) {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1);
  if (current <= 2) return [1, 2, 3, count];
  if (current >= count - 1) return [1, count - 2, count - 1, count];
  return [1, current - 1, current, current + 1, count];
}

export default function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
}: TablePaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = page + 1;
  const pageNumbers = [...new Set(visiblePages(current, pageCount))];

  return (
    <div className="flex min-h-15 flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-2 sm:px-6 dark:border-gray-800">
      <p
        className="shrink-0 text-xs whitespace-nowrap text-gray-700 sm:text-sm dark:text-gray-300"
        aria-live="polite"
      >
        {page + 1} of {pageCount}
      </p>
      <Pagination
        aria-label="Table pagination"
        className="ms-auto me-0 w-auto min-w-0 max-w-full justify-end"
      >
        <PaginationContent className="flex-wrap justify-end gap-1 sm:gap-1.5">
          <PaginationItem>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Previous page"
              disabled={page === 0}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeftIcon className="size-4 rtl:rotate-180" />
            </Button>
          </PaginationItem>
          {pageNumbers.flatMap((number, index) => [
            ...(index > 0 && number > pageNumbers[index - 1] + 1
              ? [<PaginationItem key={`before-${number}`}><PaginationEllipsis /></PaginationItem>]
              : []),
            <PaginationItem key={number}>
              <Button
                size="icon-sm"
                variant={current === number ? "default" : "outline"}
                aria-current={current === number ? "page" : undefined}
                aria-label={`Page ${number}`}
                onClick={() => onPageChange(number - 1)}
              >
                {number}
              </Button>
            </PaginationItem>,
          ])}
          <PaginationItem>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Next page"
              disabled={page + 1 >= pageCount}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRightIcon className="size-4 rtl:rotate-180" />
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
