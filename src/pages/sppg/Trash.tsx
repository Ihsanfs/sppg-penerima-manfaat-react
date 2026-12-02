import { api } from "@/api";
import {
  AlertBanner,
  FormField,
  LoadingState,
  PageHeading,
} from "@/components/sppg/common";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import { ErrorModal } from "@/components/sppg/error-modal";
import FormModal from "@/components/sppg/form-modal";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "@/i18n";
import { SearchIcon } from "@/icons";
import type { Beneficiary, OptionsData } from "@/pages/sppg/types";
import { toErrorMessage } from "@/utils/error-message";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

const helper = createSppgColumnHelper<Beneficiary>();

const STATUS_LABEL: Record<string, string> = {
  aktif: "Aktif",
  non_aktif: "Non aktif",
  pindah: "Pindah",
  lulus: "Lulus",
};

// Pilihan jumlah baris per halaman tabel (default 10), sama seperti halaman
// Daftar Penerima Manfaat.
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100, 200];
const DEFAULT_PAGE_SIZE = 10;

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Sampah (Trash) penerima manfaat.
 *
 * Baris yang "dihapus" dari halaman Daftar Penerima Manfaat maupun dialog
 * detail lembaga arsip TIDAK dihapus permanen: mereka hanya dipindahkan
 * ke sini (deleted_at terisi, status aslinya dipertahankan) dan bisa
 * dipulihkan kapan pun. Selama di Sampah, baris tidak masuk hitungan,
 * daftar, arsip, maupun ekspor. Tidak ada tombol hapus permanen di
 * halaman ini — sesuai perintah, penghapusan permanen tidak ada.
 */
export default function Trash() {
  const t = useTranslations("trash");
  const [rows, setRows] = useState<Beneficiary[]>([]);
  const [options, setOptions] = useState<OptionsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const listRequestId = useRef(0);

  // Pilihan checkbox untuk pulihkan massal (disimpan per id agar tetap
  // terpilih saat pindah halaman).
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(
    new Set(),
  );
  const [selectedRows, setSelectedRows] = useState<
    Record<number, Beneficiary>
  >({});

  const [restoreTargets, setRestoreTargets] = useState<Beneficiary[]>([]);
  const [restoreReason, setRestoreReason] = useState("");
  const [restoring, setRestoring] = useState(false);

  const kategoriLabel = (kode: string) =>
    options?.penerima.find((item) => item.kode === kode)?.nama ?? kode;

  const loadList = async (query: string, page = 0, size = pageSize) => {
    const requestId = ++listRequestId.current;
    setListLoading(true);
    try {
      const result = await api.trashBeneficiaries({
        q: query,
        page: page + 1,
        limit: size,
      });
      if (listRequestId.current !== requestId) return;
      // Bila halaman yang diminta sudah kosong (mis. setelah pulihkan
      // massal), mundur ke halaman terakhir yang masih berisi data.
      if (result.data.length === 0 && page > 0 && (result.total ?? 0) > 0) {
        const lastPage = Math.max(
          0,
          Math.ceil((result.total ?? 0) / size) - 1,
        );
        if (lastPage !== page) {
          const retry = await api.trashBeneficiaries({
            q: query,
            page: lastPage + 1,
            limit: size,
          });
          if (listRequestId.current !== requestId) return;
          setRows(retry.data);
          setTotal(retry.total ?? 0);
          setPageIndex(lastPage);
          return;
        }
      }
      setRows(result.data);
      setTotal(result.total ?? 0);
      setPageIndex(page);
    } catch (err) {
      if (listRequestId.current !== requestId) return;
      setError(toErrorMessage(err, t("loadFailed")));
    } finally {
      if (listRequestId.current === requestId) setListLoading(false);
    }
  };

  const handlePageChange = (nextPageIndex: number) => {
    void loadList(q, nextPageIndex);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    void loadList(q, 0, size);
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const optionData = await api.options();
      setOptions(optionData);
      await loadList("", 0);
    } catch (err) {
      setError(toErrorMessage(err, t("loadFailed")));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  // Debounce 300 ms: mengetik di kotak pencarian tidak langsung memuat ulang.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setQ((prev) => (prev === searchInput.trim() ? prev : searchInput.trim()));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  // Muat ulang daftar setiap pencarian berubah: kembali ke halaman 1 dan
  // kosongkan pilihan checkbox.
  const qReady = useRef(false);
  useEffect(() => {
    if (!qReady.current) {
      qReady.current = true;
      return;
    }
    setSelectedIds(new Set());
    setSelectedRows({});
    void loadList(q, 0);
  }, [q]);

  const clearSelection = () => {
    setSelectedIds(new Set());
    setSelectedRows({});
  };

  const toggleSelection = (row: Beneficiary, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(row.id);
      else next.delete(row.id);
      return next;
    });
    setSelectedRows((prev) => {
      const next = { ...prev };
      if (checked) next[row.id] = row;
      else delete next[row.id];
      return next;
    });
  };

  const toggleAll = (checked: boolean) => {
    if (checked) {
      const ids = rows.map((row) => row.id);
      setSelectedIds(new Set(ids));
      setSelectedRows(Object.fromEntries(rows.map((row) => [row.id, row])));
    } else {
      clearSelection();
    }
  };

  const allSelected =
    rows.length > 0 && rows.every((row) => selectedIds.has(row.id));

  // Setelah pulihkan, arsip hari ini dan sesudahnya ikut berubah (lembaga
  // yang dipulihkan kembali masuk hitungan). Arsip sebelum hari ini tidak
  // disentuh. Kegagalan propagasi tidak membatalkan pemulihan — hanya
  // dilaporkan supaya bisa dicoba lagi.
  const propagate = async (institutionIds: number[]) => {
    const unique = [...new Set(institutionIds)];
    if (unique.length === 0) return;
    try {
      await api.refreshLiveArchives(unique);
    } catch (err) {
      setError(toErrorMessage(err, t("propagateFailed")));
    }
  };

  const openRestore = (targets: Beneficiary[]) => {
    if (targets.length === 0) return;
    setRestoreTargets(targets);
    setRestoreReason("");
    setNotice(null);
    setError(null);
  };

  const confirmRestore = async () => {
    if (restoreTargets.length === 0) return;
    setRestoring(true);
    setError(null);
    const reason = restoreReason.trim() || undefined;
    const institutionIds = restoreTargets.map((row) => row.institution_id);
    let success = 0;
    let failed = 0;
    for (const row of restoreTargets) {
      try {
        await api.restoreBeneficiary(row.id, reason);
        success += 1;
      } catch {
        failed += 1;
      }
    }
    setRestoring(false);
    setRestoreTargets([]);
    setRestoreReason("");
    clearSelection();
    if (success > 0) {
      setNotice(t("restored", { count: success }));
      await propagate(institutionIds);
    }
    if (failed > 0) {
      setError(t("partialFailed", { failed, total: restoreTargets.length }));
    }
    await loadList(q, pageIndex);
  };

  const columns = helper.columns([
    helper.display({
      id: "select",
      header: () => (
        <Checkbox
          checked={allSelected}
          onCheckedChange={(checked) => toggleAll(checked === true)}
          aria-label={t("table.selectAll")}
        />
      ),
      cell: (info) => (
        <Checkbox
          checked={selectedIds.has(info.row.original.id)}
          onCheckedChange={(checked) =>
            toggleSelection(info.row.original, checked === true)
          }
          aria-label={t("table.selectRow", { nama: info.row.original.nama })}
        />
      ),
    }),
    helper.display({
      id: "no",
      header: "No",
      cell: (info) => pageIndex * pageSize + info.row.getDisplayIndex() + 1,
    }),
    helper.accessor("nama", {
      id: "nama",
      header: t("table.nama"),
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("institution_nama", {
      id: "institution_nama",
      header: t("table.lembaga"),
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("kategori", {
      id: "kategori",
      header: t("table.kategori"),
      cell: (info) => (
        <Badge size="sm" variant="light" color="gray">
          {kategoriLabel(info.getValue())}
        </Badge>
      ),
    }),
    helper.accessor("kelas", {
      id: "kelas",
      header: t("table.kelas"),
      cell: (info) => {
        const value = info.getValue();
        return value === null || value === undefined ? "-" : String(value);
      },
    }),
    helper.accessor("status", {
      id: "status",
      header: t("table.status"),
      cell: (info) => (
        <Badge size="sm" variant="light" color="gray">
          {STATUS_LABEL[info.getValue()] ?? info.getValue()}
        </Badge>
      ),
    }),
    helper.accessor("deleted_reason", {
      id: "deleted_reason",
      header: t("table.alasan"),
      cell: (info) => (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {info.getValue() || "-"}
        </span>
      ),
    }),
    helper.accessor("deleted_at", {
      id: "deleted_at",
      header: t("table.dihapusPada"),
      cell: (info) => (
        <span className="whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">
          {formatDateTime(info.getValue())}
        </span>
      ),
    }),
    helper.accessor("deleted_by_name", {
      id: "deleted_by_name",
      header: t("table.dihapusOleh"),
      cell: (info) => info.getValue() || "-",
    }),
    helper.display({
      id: "actions",
      header: t("table.aksi"),
      cell: (info) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => openRestore([info.row.original])}
        >
          {t("table.restore")}
        </Button>
      ),
    }),
  ]);

  return (
    <div>
      <PageMeta
        title="Sampah — SPPG Samarang"
        description="Penerima manfaat yang dipindahkan ke Sampah dan bisa dipulihkan"
      />
      <PageHeading
        title={t("title")}
        description={t("description")}
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => setError(null)}
        onRetry={() => load()}
      />

      <AlertBanner message={t("info")} />
      {notice && <AlertBanner message={notice} variant="success" />}

      {loading ? (
        <LoadingState />
      ) : (
        <>
          <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="min-w-52 flex-1">
                <InputGroupAddon>
                  <SearchIcon className="size-4 text-gray-400" />
                </InputGroupAddon>
                <InputGroupInput
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("searchPlaceholder")}
                />
              </InputGroup>
              {listLoading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                  <Spinner className="size-3.5" />
                  {t("loading")}
                </span>
              )}
              {selectedIds.size > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    openRestore(
                      Array.from(selectedIds)
                        .map((id) => selectedRows[id])
                        .filter((row): row is Beneficiary => Boolean(row)),
                    )
                  }
                >
                  {t("bulkRestore.button", { count: selectedIds.size })}
                </Button>
              )}
              <label
                htmlFor="trash-page-size"
                className="ms-auto flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"
              >
                {t("table.pageSize")}
                <select
                  id="trash-page-size"
                  className="h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  value={pageSize}
                  onChange={(event) =>
                    handlePageSizeChange(Number(event.target.value))
                  }
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {t("total", { total })}
              </span>
              <Link
                to="/admin/beneficiaries"
                className="text-sm font-medium text-brand-500 hover:underline"
              >
                {t("backToBeneficiaries")}
              </Link>
            </div>
          </div>

          <DataTable
            key={q}
            data={rows}
            columns={columns}
            title={t("table.title")}
            description={t("table.description")}
            hideSearch
            pageSize={pageSize}
            serverPagination={{
              pageIndex,
              pageCount: Math.max(1, Math.ceil(total / pageSize)),
              total,
              onPageChange: handlePageChange,
            }}
          />
        </>
      )}

      <FormModal
        open={restoreTargets.length > 0}
        onClose={() => setRestoreTargets([])}
        title={
          restoreTargets.length > 1
            ? t("restoreBulk.title")
            : t("restore.title")
        }
        description={t("restore.description", { count: restoreTargets.length })}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRestoreTargets([])}
            >
              {t("restore.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => void confirmRestore()}
              disabled={restoring}
            >
              {restoring ? t("restore.restoring") : t("restore.confirm")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-700 dark:bg-white/3">
            <p className="text-xs font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
              {t("restore.selectedTitle")}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 ps-5 font-medium text-gray-800 dark:text-white/90">
              {restoreTargets.slice(0, 5).map((row) => (
                <li key={row.id}>{row.nama}</li>
              ))}
            </ul>
            {restoreTargets.length > 5 && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {t("restore.andMore", { count: restoreTargets.length - 5 })}
              </p>
            )}
          </div>
          <FormField label={t("restore.reason")}>
            <Textarea
              value={restoreReason}
              onChange={(event) => setRestoreReason(event.target.value)}
              placeholder={t("restore.reasonPlaceholder")}
            />
          </FormField>
        </div>
      </FormModal>
    </div>
  );
}
