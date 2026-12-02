import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchIcon } from "@/icons";
import { cn } from "@/utils";
import {
  type ColumnDef,
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  flexRender,
  globalFilteringFeature,
  type PaginationState,
  type Row,
  type RowData,
  rowPaginationFeature,
  rowSortingFeature,
  type SortingState,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { type ReactNode, useEffect, useState } from "react";

// Fitur TanStack Table v9: filter global, sorting, dan pagination.
export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns,
  sortFns,
});

export function createSppgColumnHelper<T extends RowData>() {
  return createColumnHelper<typeof dataTableFeatures, T>();
}

export type DataTableColumn<T extends RowData> = ColumnDef<
  typeof dataTableFeatures,
  T,
  unknown
>;

type DataTableProps<T extends RowData & { id: number | string }> = {
  data: T[];
  columns: DataTableColumn<T>[];
  title?: string;
  description?: string;
  searchPlaceholder?: string;
  // Sembunyikan kotak pencarian bawaan (halaman memakai pencarian sendiri,
  // mis. pencarian server-side). Default false — perilaku lama tidak berubah.
  hideSearch?: boolean;
  pageSize?: number;
  toolbar?: ReactNode;
  className?: string;
  getRowId?: (row: T) => string;
};

export default function DataTable<T extends RowData & { id: number | string }>({
  data,
  columns,
  title,
  description,
  searchPlaceholder = "Cari data...",
  hideSearch = false,
  pageSize = 8,
  toolbar,
  className,
  getRowId,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize,
  });
  const [sorting, setSorting] = useState<SortingState>([]);

  const globalFilterFn = (
    row: Row<typeof dataTableFeatures, T>,
    _columnId: string,
    filterValue: unknown,
  ): boolean => {
    const query = String(filterValue ?? "").trim().toLowerCase();
    if (!query) return true;
    return JSON.stringify(row.original).toLowerCase().includes(query);
  };

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    getRowId: (row: T) => getRowId?.(row) ?? String(row.id),
    state: {
      globalFilter: search,
      pagination,
      sorting,
    },
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    globalFilterFn,
  });

  const pageCount = Math.max(1, table.getPageCount());
  const totalRows = table.getFilteredRowModel().rows.length;
  const rows = table.getRowModel().rows;
  const start = totalRows === 0 ? 0 : pagination.pageIndex * pageSize + 1;
  const end = Math.min((pagination.pageIndex + 1) * pageSize, totalRows);

  useEffect(() => {
    setPagination((prev) => {
      if (prev.pageSize === pageSize) return prev;
      return { pageIndex: 0, pageSize };
    });
  }, [pageSize]);

  useEffect(() => {
    if (pagination.pageIndex >= pageCount) {
      setPagination((prev) => ({
        ...prev,
        pageIndex: Math.max(0, pageCount - 1),
      }));
    }
  }, [pageCount, pagination.pageIndex]);

  const handleSearch = (value: string) => {
    setSearch(value);
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  };

  return (
    <div
      className={cn(
        "w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      {(title || toolbar || !hideSearch) && (
        <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            {title && (
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {description}
              </p>
            )}
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            {!hideSearch && (
              <InputGroup className="h-10 sm:w-64">
                <InputGroupAddon align="inline-start">
                  <SearchIcon className="size-5 text-gray-400" />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={search}
                  placeholder={searchPlaceholder}
                  onChange={(event) => handleSearch(event.target.value)}
                />
              </InputGroup>
            )}
            {toolbar}
          </div>
        </div>
      )}

      <ScrollArea className="w-full">
        <Table>
          <TableHeader className="border-y border-gray-100 bg-gray-50/60 dark:border-gray-800 dark:bg-white/3">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableCell
                      isHeader
                      key={header.id}
                      className="h-11 whitespace-nowrap px-4 py-3 text-start text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="flex items-center gap-1.5 transition-colors hover:text-brand-500"
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          <span className="text-[10px]">
                            {sorted === "asc"
                              ? "▲"
                              : sorted === "desc"
                                ? "▼"
                                : "↕"}
                          </span>
                        </button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={Math.max(1, columns.length)}
                  className="px-6 py-12 text-center text-sm text-gray-500 dark:text-gray-400"
                >
                  Tidak ada data yang cocok.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="border-b border-gray-100 transition-colors hover:bg-gray-50/70 dark:border-gray-800 dark:hover:bg-white/3"
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className="px-4 py-3 text-sm whitespace-nowrap text-gray-700 dark:text-gray-300"
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </ScrollArea>

      <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-gray-800">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Menampilkan <span className="font-medium text-gray-700 dark:text-gray-200">{start}</span>–
          <span className="font-medium text-gray-700 dark:text-gray-200">{end}</span> dari{" "}
          <span className="font-medium text-gray-700 dark:text-gray-200">{totalRows}</span> data
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={pagination.pageIndex <= 0}
            onClick={() =>
              setPagination((prev) => ({
                ...prev,
                pageIndex: Math.max(0, prev.pageIndex - 1),
              }))
            }
          >
            Sebelumnya
          </Button>
          <span className="min-w-20 text-center text-sm text-gray-600 dark:text-gray-300">
            {Math.min(pagination.pageIndex + 1, pageCount)} / {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={pagination.pageIndex + 1 >= pageCount}
            onClick={() =>
              setPagination((prev) => ({
                ...prev,
                pageIndex: Math.min(pageCount - 1, prev.pageIndex + 1),
              }))
            }
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </div>
  );
}
