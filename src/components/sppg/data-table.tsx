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
  type OnChangeFn,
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

// Paginasi server-side: halaman dikendalikan pemanggil (data yang diberikan
// sudah merupakan SATU halaman dari server). Bila diisi, tabel tidak lagi
// mem-paginasi baris secara client-side; tombol Sebelumnya/Berikutnya
// memanggil onPageChange dan pemanggil memuat halaman itu dari server.
export type ServerPagination = {
  pageIndex: number;
  pageCount: number;
  total: number;
  onPageChange: (pageIndex: number) => void;
};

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
  serverPagination?: ServerPagination;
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
  serverPagination,
  toolbar,
  className,
  getRowId,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [clientPagination, setClientPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize,
  });
  const [sorting, setSorting] = useState<SortingState>([]);

  // Mode server: indeks halaman dikendalikan pemanggil; mode client:
  // tabel mem-paginasi baris yang sudah dimuat seperti sebelumnya.
  const pagination: PaginationState = serverPagination
    ? { pageIndex: serverPagination.pageIndex, pageSize }
    : clientPagination;

  const handlePaginationChange: OnChangeFn<PaginationState> = (updater) => {
    if (serverPagination) {
      const next =
        typeof updater === "function" ? updater(pagination) : updater;
      if (next.pageIndex !== pagination.pageIndex) {
        serverPagination.onPageChange(next.pageIndex);
      }
      return;
    }
    setClientPagination(updater);
  };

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
    onPaginationChange: handlePaginationChange,
    onSortingChange: setSorting,
    globalFilterFn,
    // Mode server: tabel tidak mem-paginasi sendiri; jumlah halaman dan
    // total baris berasal dari server. Matikan auto-reset indeks halaman
    // agar pemuatan halaman baru tidak memicu lompatan kembali ke halaman 1.
    manualPagination: Boolean(serverPagination),
    autoResetPageIndex: serverPagination ? false : undefined,
    pageCount: serverPagination?.pageCount,
    rowCount: serverPagination?.total,
  });

  const pageCount = serverPagination
    ? Math.max(1, serverPagination.pageCount)
    : Math.max(1, table.getPageCount());
  const totalRows = serverPagination
    ? serverPagination.total
    : table.getFilteredRowModel().rows.length;
  const rows = table.getRowModel().rows;
  const start = totalRows === 0 ? 0 : pagination.pageIndex * pageSize + 1;
  const end = Math.min((pagination.pageIndex + 1) * pageSize, totalRows);

  useEffect(() => {
    if (serverPagination) return;
    setClientPagination((prev) => {
      if (prev.pageSize === pageSize) return prev;
      return { pageIndex: 0, pageSize };
    });
  }, [pageSize, serverPagination]);

  useEffect(() => {
    if (serverPagination) return;
    if (clientPagination.pageIndex >= pageCount) {
      setClientPagination((prev) => ({
        ...prev,
        pageIndex: Math.max(0, pageCount - 1),
      }));
    }
  }, [pageCount, clientPagination.pageIndex, serverPagination]);

  const handleSearch = (value: string) => {
    setSearch(value);
    handlePaginationChange({ pageIndex: 0, pageSize });
  };

  const goToPage = (pageIndex: number) => {
    handlePaginationChange({ pageIndex, pageSize });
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
              goToPage(Math.max(0, pagination.pageIndex - 1))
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
              goToPage(Math.min(pageCount - 1, pagination.pageIndex + 1))
            }
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </div>
  );
}
