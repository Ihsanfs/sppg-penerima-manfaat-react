import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { api } from "@/api";
import { AlertBanner, LoadingState } from "@/components/sppg/common";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "@/i18n";
import { SearchIcon, XIcon } from "@/icons";
import type {
  Beneficiary,
  DailyReportDetailKey,
  DataPenerimaManfaatData,
  OptionsData,
  SnapshotInstitution,
} from "@/pages/sppg/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const GRUP_URUTAN = [
  "tk_paud",
  "sd_1_3",
  "sd_4_6",
  "smk",
  "guru",
  "balita",
  "bumil",
  "busui",
  "kader",
] as const;

const GRUP_LABELS: Record<string, string> = {
  tk_paud: "TK / PAUD",
  sd_1_3: "Kelas 1-3 SD",
  sd_4_6: "Kelas 4-6 SD",
  smk: "SMP / SMK",
  guru: "Guru",
  balita: "Balita",
  bumil: "Ibu Hamil",
  busui: "Ibu Menyusui",
  kader: "Kader",
};

const JENJANG_LABEL: Record<string, string> = {
  tk_paud: "TK / PAUD",
  sd: "SD",
  smp: "SMP",
  sma: "SMA",
  smk: "SMK",
  slb: "SLB",
  lainnya: "Lainnya",
};

function todayISO() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

function formatLong(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatShort(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function monthLabel(bulan: string) {
  return new Date(`${bulan}-01T00:00:00`).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
}

function shiftMonth(bulan: string, delta: number) {
  const [year, month] = bulan.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function buildCalendar(
  bulan: string,
  selected: string,
  today: string,
  savedDates: string[],
) {
  const [year, month] = bulan.split("-").map(Number);
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startDow = (first.getDay() + 6) % 7; // Monday = 0
  const saved = new Set(savedDates);

  const cells: Array<null | {
    tanggal: string;
    hari: number;
    isToday: boolean;
    isSelected: boolean;
    isFuture: boolean;
    hasReport: boolean;
  }> = [];

  for (let i = 0; i < startDow; i += 1) cells.push(null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    const tanggal = `${bulan}-${String(day).padStart(2, "0")}`;
    cells.push({
      tanggal,
      hari: day,
      isToday: tanggal === today,
      isSelected: tanggal === selected,
      isFuture: tanggal > today,
      hasReport: saved.has(tanggal),
    });
  }

  return cells;
}

const n = (value: unknown) => Number(value || 0);
const dash = (value: unknown) => (n(value) > 0 ? String(n(value)) : "-");

const DETAIL_KEYS: DailyReportDetailKey[] = [
  "tk_paud",
  "kelas_1",
  "kelas_2",
  "kelas_3",
  "kelas_4",
  "kelas_5",
  "kelas_6",
  "smk",
  "guru",
  "balita",
  "bumil",
  "busui",
  "kader",
];

/** Jumlah baris penerima yang dimuat per halaman dialog detail lembaga. */
const DETAIL_PAGE_SIZE = 100;

/** Kategori yang memakai kolom kelas (SD kelas 1–6, SMK/SMP kelas 1–3). */
const KELAS_KATEGORI = ["sd", "smk", "SMP"];

/**
 * Filter server-side dialog detail lembaga — pola sama seperti halaman
 * Daftar Penerima Manfaat, kecuali Kategori dan Kelas berupa DAFTAR
 * pilihan (checkbox): opsinya dibatasi ke kategori/kelas milik lembaga
 * itu saja, dan semuanya terpilih secara default saat dialog dibuka.
 */
type DetailFilter = {
  kategori: string[];
  jenis_kelamin: string;
  kelas: string[];
  status: string;
};

const emptyDetailFilter: DetailFilter = {
  kategori: [],
  jenis_kelamin: "",
  kelas: [],
  status: "",
};

/** Samakan dua filter (urutan pilihan tidak penting). */
function sameDetailFilter(a: DetailFilter, b: DetailFilter) {
  const sorted = (list: string[]) => [...list].sort().join(",");
  return (
    sorted(a.kategori) === sorted(b.kategori) &&
    a.jenis_kelamin === b.jenis_kelamin &&
    sorted(a.kelas) === sorted(b.kelas) &&
    a.status === b.status
  );
}

const selectClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

/** Rincian yang bisa diubah untuk satu baris lembaga, mengikuti kolom tabel. */
function editableFields(row: SnapshotInstitution): DailyReportDetailKey[] {
  if (row.tipe === "posyandu") return ["balita", "bumil", "busui", "kader"];
  if (row.jenjang === "tk_paud") return ["tk_paud", "guru"];
  if (row.jenjang === "sd")
    return ["kelas_1", "kelas_2", "kelas_3", "kelas_4", "kelas_5", "kelas_6", "guru"];
  if (row.jenjang === "smk") return ["kelas_1", "kelas_2", "kelas_3", "guru"];
  return ["guru"];
}

/**
 * Kategori + kelas yang dimiliki lembaga ini menurut rincian arsipnya
 * (hanya yang jumlahnya > 0). Bukan daftar global: SMK Al Madani misalnya
 * hanya punya smk (Kelas 1–3) dan guru. Baris SMK lama yang smk-nya masih
 * gabungan (kelas 1–3 masih 0) tetap menyertakan kategori smk tanpa kelas.
 */
function institutionFilterOptions(row: SnapshotInstitution): {
  kategori: string[];
  kelas: number[];
} {
  const kategori: string[] = [];
  const kelas: number[] = [];
  const addKategori = (kode: string) => {
    if (!kategori.includes(kode)) kategori.push(kode);
  };
  for (const key of editableFields(row)) {
    if (n(row.rincian?.[key]) <= 0) continue;
    if (
      key === "tk_paud" ||
      key === "guru" ||
      key === "balita" ||
      key === "bumil" ||
      key === "busui" ||
      key === "kader"
    ) {
      addKategori(key);
    } else if (key.startsWith("kelas_")) {
      addKategori(row.jenjang === "smk" ? "smk" : "sd");
      kelas.push(Number(key.slice("kelas_".length)));
    }
  }
  if (
    row.jenjang === "smk" &&
    n(row.rincian?.smk) > 0 &&
    kelas.length === 0
  ) {
    addKategori("smk");
  }
  return { kategori, kelas: kelas.sort((a, b) => a - b) };
}

/** Filter awal dialog: kategori + kelas milik lembaga, semuanya terpilih. */
function defaultDetailFilter(row: SnapshotInstitution): DetailFilter {
  const options = institutionFilterOptions(row);
  return {
    kategori: options.kategori,
    jenis_kelamin: "",
    kelas: options.kelas.map(String),
    status: "",
  };
}

function buildDetailSchema(message: string) {
  const field = z.coerce
    .number({ invalid_type_error: message })
    .int(message)
    .min(0, message);
  return z.object({
    tk_paud: field,
    kelas_1: field,
    kelas_2: field,
    kelas_3: field,
    kelas_4: field,
    kelas_5: field,
    kelas_6: field,
    smk: field,
    guru: field,
    balita: field,
    bumil: field,
    busui: field,
    kader: field,
  });
}

type DetailFormValues = z.infer<ReturnType<typeof buildDetailSchema>>;

export default function DataPenerimaManfaat() {
  const today = todayISO();
  const [tanggal, setTanggal] = useState(today);
  const [bulan, setBulan] = useState(today.slice(0, 7));
  const [data, setData] = useState<DataPenerimaManfaatData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tanggalSimpan, setTanggalSimpan] = useState(today);
  const t = useTranslations("dataPenerimaManfaat");
  const [editRow, setEditRow] = useState<SnapshotInstitution | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [detailRow, setDetailRow] = useState<SnapshotInstitution | null>(null);
  const [detailRows, setDetailRows] = useState<Beneficiary[]>([]);
  const [detailTotal, setDetailTotal] = useState(0);
  const [detailPage, setDetailPage] = useState(1);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotice, setDetailNotice] = useState<string | null>(null);
  /** Pilihan checkbox nonaktifkan massal di dialog detail lembaga. */
  const [detailSelectedIds, setDetailSelectedIds] = useState<
    ReadonlySet<number>
  >(new Set());
  const [detailBulkDeactivateOpen, setDetailBulkDeactivateOpen] =
    useState(false);
  const [detailBulkDeactivateReason, setDetailBulkDeactivateReason] =
    useState("");
  const [detailBulkDeactivating, setDetailBulkDeactivating] = useState(false);
  /** Teks yang diketik di kotak pencarian dialog detail lembaga. */
  const [detailSearch, setDetailSearch] = useState("");
  /** Kata kunci pencarian yang sudah diterapkan ke server (debounce). */
  const [detailQuery, setDetailQuery] = useState("");
  /** Filter yang sedang diterapkan di dialog detail lembaga. */
  const [detailFilter, setDetailFilter] = useState<DetailFilter>(
    emptyDetailFilter,
  );
  /** Filter yang terakhir kali dimuat dari server (mencegah muat ganda saat dialog dibuka). */
  const appliedDetailFilterRef = useRef<DetailFilter>(emptyDetailFilter);
  const [rowBusyId, setRowBusyId] = useState<number | null>(null);
  const [editBeneficiary, setEditBeneficiary] = useState<Beneficiary | null>(
    null,
  );
  const [editBeneficiaryForm, setEditBeneficiaryForm] = useState({
    nama: "",
    kategori: "",
    kelas: "",
    status: "aktif",
    alasan: "",
  });
  const [editBeneficiaryError, setEditBeneficiaryError] = useState<
    string | null
  >(null);
  const [editBeneficiarySaving, setEditBeneficiarySaving] = useState(false);
  const [deleteBeneficiaryTarget, setDeleteBeneficiaryTarget] =
    useState<Beneficiary | null>(null);
  const [deleteBeneficiaryReason, setDeleteBeneficiaryReason] = useState("");
  const [deleteBeneficiaryError, setDeleteBeneficiaryError] = useState<
    string | null
  >(null);
  const [deleteBeneficiarySaving, setDeleteBeneficiarySaving] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState<OptionsData | null>(
    null,
  );
  const detailRequestRef = useRef(0);

  const detailSchema = useMemo(
    () => buildDetailSchema(t("editDetail.invalidNumber")),
    [t],
  );
  const editForm = useForm<DetailFormValues>({
    resolver: zodResolver(detailSchema),
    defaultValues: Object.fromEntries(
      DETAIL_KEYS.map((key) => [key, 0]),
    ) as DetailFormValues,
  });

  const load = useCallback(
    (targetTanggal: string, targetBulan: string) => {
      setLoading(true);
      setError(null);
      return api
        .dataPenerimaManfaat({ tanggal: targetTanggal, bulan: targetBulan })
        .then((result) => {
          setData(result);
          return result;
        })
        .catch((err: Error) => {
          setError(err.message);
          return null;
        })
        .finally(() => setLoading(false));
    },
    [],
  );

  useEffect(() => {
    void load(tanggal, bulan);
  }, [tanggal, bulan, load]);

  // Arsip tersimpan (bukan hari ini, bukan carry-forward): rinciannya bisa diubah.
  const isArchiveSaved = Boolean(
    data && !data.isToday && data.report && !data.fallbackDate,
  );

  const openEdit = (row: SnapshotInstitution) => {
    editForm.reset(
      Object.fromEntries(
        DETAIL_KEYS.map((key) => [key, n(row.rincian?.[key])]),
      ) as DetailFormValues,
    );
    setEditRow(row);
  };

  const kategoriLabel = (kode: string) =>
    categoryOptions?.penerima.find((item) => item.kode === kode)?.nama ?? kode;

  const statusLabel = (status: string) => {
    const known: Record<string, string> = {
      aktif: t("detail.status.aktif"),
      non_aktif: t("detail.status.non_aktif"),
      pindah: t("detail.status.pindah"),
      lulus: t("detail.status.lulus"),
    };
    return known[status] ?? status;
  };

  /**
   * Muat satu halaman daftar penerima lembaga (server-side, mengikuti kata
   * kunci pencarian dan filter yang sedang diterapkan). `append` true
   * menambah baris ke daftar yang sudah ada (tombol "Muat lagi"), false
   * menggantinya.
   */
  const loadDetailPage = useCallback(
    (
      row: SnapshotInstitution,
      page: number,
      query: string,
      filters: DetailFilter,
      append: boolean,
    ) => {
      // Tidak ada kategori yang dipilih = tidak ada baris yang cocok;
      // jangan panggil server.
      if (filters.kategori.length === 0) {
        detailRequestRef.current += 1;
        setDetailRows([]);
        setDetailTotal(0);
        setDetailPage(1);
        setDetailError(null);
        setDetailLoading(false);
        return;
      }
      const requestId = detailRequestRef.current + 1;
      detailRequestRef.current = requestId;
      setDetailLoading(true);
      setDetailError(null);
      api
        .beneficiariesByInstitution(
          row.id,
          page,
          DETAIL_PAGE_SIZE,
          query,
          filters,
        )
        .then((result) => {
          if (detailRequestRef.current !== requestId) return;
          setDetailRows((prev) =>
            append ? [...prev, ...result.data] : result.data,
          );
          setDetailTotal(result.total);
          setDetailPage(result.page);
        })
        .catch((err: Error) => {
          if (detailRequestRef.current !== requestId) return;
          setDetailError(err.message);
        })
        .finally(() => {
          if (detailRequestRef.current !== requestId) return;
          setDetailLoading(false);
        });
    },
    [],
  );

  /** Buka dialog detail lembaga dan muat halaman pertama daftar penerimanya. */
  const openDetail = (row: SnapshotInstitution) => {
    detailRequestRef.current += 1;
    const initialFilter = defaultDetailFilter(row);
    setDetailRow(row);
    setDetailRows([]);
    setDetailTotal(0);
    setDetailPage(1);
    setDetailError(null);
    setDetailNotice(null);
    setDetailSelectedIds(new Set());
    setDetailSearch("");
    setDetailQuery("");
    setDetailFilter(initialFilter);
    appliedDetailFilterRef.current = initialFilter;
    if (!categoryOptions) {
      api
        .options()
        .then((result) => setCategoryOptions(result))
        .catch(() => undefined);
    }
    loadDetailPage(row, 1, "", initialFilter, false);
  };

  const loadMoreDetail = () => {
    if (!detailRow || detailLoading) return;
    loadDetailPage(detailRow, detailPage + 1, detailQuery, detailFilter, true);
  };

  const closeDetail = () => {
    detailRequestRef.current += 1;
    setDetailRow(null);
    setDetailNotice(null);
    setDetailSelectedIds(new Set());
    setDetailSearch("");
    setDetailQuery("");
    setDetailFilter(emptyDetailFilter);
    appliedDetailFilterRef.current = emptyDetailFilter;
  };

  /**
   * Terapkan kata kunci pencarian ke server setelah pengguna berhenti mengetik
   * (debounce 300 ms). Mengubah kata kunci memuat ulang dari halaman 1 dan
   * mengosongkan pilihan checkbox (pola sama seperti halaman Daftar
   * Penerima Manfaat).
   */
  useEffect(() => {
    if (detailRow === null) return;
    const handle = window.setTimeout(() => {
      const query = detailSearch.trim();
      if (query === detailQuery) return;
      setDetailQuery(query);
      setDetailRows([]);
      setDetailTotal(0);
      setDetailPage(1);
      setDetailError(null);
      setDetailSelectedIds(new Set());
      loadDetailPage(detailRow, 1, query, detailFilter, false);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [detailSearch, detailRow, detailQuery, detailFilter, loadDetailPage]);

  /**
   * Terapkan filter ke server saat salah satu pilihan berubah: muat ulang
   * dari halaman 1 dan kosongkan pilihan checkbox. Ref
   * appliedDetailFilterRef mencegah muat ganda saat dialog baru dibuka
   * (openDetail sudah memuat halaman pertama).
   */
  useEffect(() => {
    if (detailRow === null) return;
    const prev = appliedDetailFilterRef.current;
    if (sameDetailFilter(prev, detailFilter)) return;
    appliedDetailFilterRef.current = detailFilter;
    setDetailRows([]);
    setDetailTotal(0);
    setDetailPage(1);
    setDetailError(null);
    setDetailSelectedIds(new Set());
    loadDetailPage(detailRow, 1, detailQuery, detailFilter, false);
  }, [detailFilter, detailRow, detailQuery, loadDetailPage]);

  /** Terapkan baris penerima yang baru diubah ke daftar yang sedang tampil. */
  const applyUpdatedBeneficiary = (updated: Beneficiary) => {
    setDetailRows((prev) =>
      prev.map((row) => (row.id === updated.id ? updated : row)),
    );
  };

  /**
   * Setelah perubahan dari dialog detail lembaga (nonaktifkan, aktifkan,
   * ubah, pindah ke Sampah): perbarui snapshot tanggal yang sedang tampil
   * supaya total lembaga + total tanggal ikut berubah tanpa reload manual.
   * - Arsip tersimpan: hitung ulang rincian lembaga itu dari data aktif
   *   (POST refresh) — tanggal ini DAN semua laporan tersimpan sesudahnya
   *   ikut berubah (propagasi maju); arsip sebelum tanggal ini tidak
   *   disentuh, supaya riwayat tidak ditulis ulang.
   * - Hari ini: tampilannya live, jadi muat ulang data dan samakan
   *   ringkasan dialog dengan baris lembaga yang baru.
   * - Carry-forward / tanpa laporan: tidak ada snapshot tanggal ini,
   *   tidak ada yang diperbarui.
   */
  const syncSnapshotAfterDialogChange = async () => {
    if (!detailRow || !data) return;
    if (isArchiveSaved) {
      try {
        const result = await api.refreshDailyReportDetail(
          data.tanggal,
          detailRow.id,
        );
        const updatedInstitution = result.institution;
        const report = result.report;
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            snapshot: {
              ...prev.snapshot,
              total: result.total,
              totals: {
                ...prev.snapshot.totals,
                ...Object.fromEntries(
                  GRUP_URUTAN.map((key) => [
                    key,
                    Number(report[key] ?? prev.snapshot.totals[key] ?? 0),
                  ]),
                ),
              },
              kategori_json:
                typeof report.kategori_json === "object" &&
                report.kategori_json !== null
                  ? (report.kategori_json as Record<string, number>)
                  : prev.snapshot.kategori_json,
              institusi: prev.snapshot.institusi.map((item) =>
                item.id === detailRow.id ? updatedInstitution : item,
              ),
            },
            report: prev.report
              ? {
                  ...prev.report,
                  total: result.total,
                  ...Object.fromEntries(
                    GRUP_URUTAN.map((key) => [
                      key,
                      Number(report[key] ?? 0),
                    ]),
                  ),
                  ...(typeof report.kategori_json === "object" &&
                  report.kategori_json !== null
                    ? { kategori_json: report.kategori_json }
                    : {}),
                }
              : prev.report,
          };
        });
        setDetailRow((prev) =>
          prev && prev.id === detailRow.id ? updatedInstitution : prev,
        );
      } catch {
        setDetailError(t("detail.snapshotRefreshFailed"));
      }
    } else if (data.isToday) {
      const result = await load(data.tanggal, data.bulan);
      const fresh = result?.snapshot?.institusi?.find(
        (item) => item.id === detailRow.id,
      );
      if (fresh) setDetailRow(fresh);
    }
  };

  const openEditBeneficiary = (row: Beneficiary) => {
    setEditBeneficiary(row);
    setEditBeneficiaryForm({
      nama: row.nama ?? "",
      kategori: row.kategori ?? "",
      kelas:
        row.kelas === null || row.kelas === undefined ? "" : String(row.kelas),
      status: row.status ?? "aktif",
      alasan: "",
    });
    setEditBeneficiaryError(null);
  };

  const submitEditBeneficiary = async () => {
    if (!editBeneficiary) return;
    if (!editBeneficiaryForm.nama.trim()) {
      setEditBeneficiaryError(t("detail.editBeneficiary.errorNama"));
      return;
    }
    if (!editBeneficiaryForm.kategori) {
      setEditBeneficiaryError(t("detail.editBeneficiary.errorKategori"));
      return;
    }
    if (!editBeneficiaryForm.alasan.trim()) {
      setEditBeneficiaryError(t("detail.editBeneficiary.errorAlasan"));
      return;
    }
    const needsKelas = KELAS_KATEGORI.includes(editBeneficiaryForm.kategori);
    const kelasNum = Number(editBeneficiaryForm.kelas);
    const kelasValue =
      needsKelas && editBeneficiaryForm.kelas !== "" ? kelasNum : null;
    if (
      needsKelas &&
      editBeneficiaryForm.kelas !== "" &&
      (!Number.isInteger(kelasNum) || kelasNum < 1 || kelasNum > 12)
    ) {
      setEditBeneficiaryError(t("detail.editBeneficiary.errorKelas"));
      return;
    }
    setEditBeneficiarySaving(true);
    setEditBeneficiaryError(null);
    try {
      const updated = await api.updateBeneficiary(editBeneficiary.id, {
        institution_id: editBeneficiary.institution_id,
        nama: editBeneficiaryForm.nama.trim(),
        nik: editBeneficiary.nik,
        nisn: editBeneficiary.nisn,
        jenis_kelamin: editBeneficiary.jenis_kelamin,
        kategori: editBeneficiaryForm.kategori,
        kelas: kelasValue,
        jurusan: editBeneficiary.jurusan,
        status: editBeneficiaryForm.status,
        bulan: editBeneficiary.bulan,
        tahun: editBeneficiary.tahun,
        keterangan: editBeneficiary.keterangan,
        alasan: editBeneficiaryForm.alasan.trim(),
      });
      applyUpdatedBeneficiary(updated);
      setDetailNotice(t("detail.row.updated", { nama: updated.nama }));
      setEditBeneficiary(null);
      await syncSnapshotAfterDialogChange();
    } catch (err) {
      setEditBeneficiaryError((err as Error).message);
    } finally {
      setEditBeneficiarySaving(false);
    }
  };

  /** Toggle cepat aktif ↔ nonaktif; pindah/lulus ikut kembali aktif. */
  const toggleBeneficiaryStatus = async (row: Beneficiary) => {
    if (rowBusyId !== null) return;
    const nextStatus = row.status === "aktif" ? "non_aktif" : "aktif";
    setRowBusyId(row.id);
    setDetailError(null);
    try {
      const updated = await api.updateBeneficiary(row.id, {
        institution_id: row.institution_id,
        nama: row.nama,
        nik: row.nik,
        nisn: row.nisn,
        jenis_kelamin: row.jenis_kelamin,
        kategori: row.kategori,
        kelas: row.kelas,
        jurusan: row.jurusan,
        status: nextStatus,
        bulan: row.bulan,
        tahun: row.tahun,
        keterangan: row.keterangan,
        alasan: t("detail.row.toggleReason"),
      });
      applyUpdatedBeneficiary(updated);
      setDetailNotice(t("detail.row.updated", { nama: updated.nama }));
      await syncSnapshotAfterDialogChange();
    } catch (err) {
      setDetailError((err as Error).message);
    } finally {
      setRowBusyId(null);
    }
  };

  const resetDetailFilter = () => {
    if (detailRow) setDetailFilter(defaultDetailFilter(detailRow));
  };

  /** Opsi kategori/kelas milik lembaga yang sedang dibuka dialognya. */
  const detailFilterOptions = useMemo(
    () => (detailRow ? institutionFilterOptions(detailRow) : null),
    [detailRow],
  );

  /** Filter masih sama dengan bawaan lembaga (semua kategori/kelas terpilih). */
  const isDetailFilterDefault =
    detailRow === null ||
    sameDetailFilter(detailFilter, defaultDetailFilter(detailRow));

  /** Centang/hapus satu pilihan dari daftar kategori atau kelas. */
  const toggleDetailFilterList = (
    field: "kategori" | "kelas",
    value: string,
    checked: boolean,
  ) => {
    setDetailFilter((prev) => {
      const list = prev[field];
      const next = checked
        ? [...list, value]
        : list.filter((item) => item !== value);
      return { ...prev, [field]: next };
    });
  };

  const toggleDetailSelection = (id: number, checked: boolean) => {
    setDetailSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleDetailAll = (checked: boolean) => {
    if (checked) {
      setDetailSelectedIds(new Set(detailRows.map((row) => row.id)));
    } else {
      setDetailSelectedIds(new Set());
    }
  };

  // Penerima terpilih di dialog ini yang masih aktif — hanya mereka yang
  // akan dinonaktifkan; yang sudah non aktif dilewati.
  const detailDeactivateTargets = detailRows
    .filter(
      (row) => detailSelectedIds.has(row.id) && row.status === "aktif",
    )
    .sort((a, b) => a.id - b.id);

  const openDetailBulkDeactivate = () => {
    if (detailDeactivateTargets.length === 0) {
      setDetailError(t("detail.bulkDeactivate.noneActive"));
      return;
    }
    setDetailBulkDeactivateReason("");
    setDetailNotice(null);
    setDetailError(null);
    setDetailBulkDeactivateOpen(true);
  };

  // Nonaktifkan massal di dialog detail lembaga: pola sama seperti halaman
  // Daftar Penerima — status jadi non_aktif, data tetap tersimpan dan bisa
  // diaktifkan kembali; badan PUT harus lengkap seperti toggle per baris.
  const confirmDetailBulkDeactivate = async () => {
    if (detailDeactivateTargets.length === 0) return;
    if (!detailBulkDeactivateReason.trim()) {
      setDetailError(t("detail.bulkDeactivate.reasonRequired"));
      return;
    }
    setDetailBulkDeactivating(true);
    setDetailError(null);
    const reason = detailBulkDeactivateReason.trim();
    let success = 0;
    let failed = 0;
    for (const row of detailDeactivateTargets) {
      try {
        const updated = await api.updateBeneficiary(row.id, {
          institution_id: row.institution_id,
          nama: row.nama,
          nik: row.nik,
          nisn: row.nisn,
          jenis_kelamin: row.jenis_kelamin,
          kategori: row.kategori,
          kelas: row.kelas,
          jurusan: row.jurusan,
          status: "non_aktif",
          bulan: row.bulan,
          tahun: row.tahun,
          keterangan: row.keterangan,
          alasan: reason,
        });
        applyUpdatedBeneficiary(updated);
        success += 1;
      } catch {
        failed += 1;
      }
    }
    setDetailBulkDeactivating(false);
    setDetailBulkDeactivateOpen(false);
    setDetailBulkDeactivateReason("");
    setDetailSelectedIds(new Set());
    if (success > 0) {
      setDetailNotice(
        t("detail.bulkDeactivate.deactivated", { count: success }),
      );
      await syncSnapshotAfterDialogChange();
    }
    if (failed > 0)
      setDetailError(
        t("detail.bulkDeactivate.partialFailed", {
          failed,
          total: detailDeactivateTargets.length,
        }),
      );
  };

  const openDeleteBeneficiary = (row: Beneficiary) => {
    setDeleteBeneficiaryTarget(row);
    setDeleteBeneficiaryReason("");
    setDeleteBeneficiaryError(null);
  };

  const confirmDeleteBeneficiary = async () => {
    if (!deleteBeneficiaryTarget) return;
    if (!deleteBeneficiaryReason.trim()) {
      setDeleteBeneficiaryError(t("detail.deleteBeneficiary.errorReason"));
      return;
    }
    setDeleteBeneficiarySaving(true);
    setDeleteBeneficiaryError(null);
    try {
      await api.deleteBeneficiary(
        deleteBeneficiaryTarget.id,
        deleteBeneficiaryReason.trim(),
      );
      const target = deleteBeneficiaryTarget;
      setDetailRows((prev) => prev.filter((row) => row.id !== target.id));
      setDetailTotal((prev) => Math.max(0, prev - 1));
      setDetailNotice(t("detail.row.deleted", { nama: target.nama }));
      setDeleteBeneficiaryTarget(null);
      setDeleteBeneficiaryReason("");
      await syncSnapshotAfterDialogChange();
    } catch (err) {
      setDeleteBeneficiaryError((err as Error).message);
    } finally {
      setDeleteBeneficiarySaving(false);
    }
  };

  const openEditFromDetail = () => {
    if (!detailRow) return;
    const row = detailRow;
    closeDetail();
    openEdit(row);
  };

  /** Daftar penerima yang sudah dimuat, dikelompokkan per kategori. */
  const detailGroups = useMemo(() => {
    const order = categoryOptions?.penerima.map((item) => item.kode) ?? [];
    const groups = new Map<string, Beneficiary[]>();
    for (const row of detailRows) {
      const list = groups.get(row.kategori) ?? [];
      list.push(row);
      groups.set(row.kategori, list);
    }
    const last = Number.MAX_SAFE_INTEGER;
    return [...groups.entries()].sort(([a], [b]) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? last : ia) - (ib === -1 ? last : ib);
    });
  }, [detailRows, categoryOptions]);

  /**
   * Nomor urut tiap baris penerima (1-based) di dalam kelompok kategorinya
   * masing-masing: tiap kelompok mulai lagi dari 1 lalu increment (1, 2, 3…).
   * Karena detailRows menampung semua halaman yang sudah dimuat, nomor dalam
   * satu kelompok berlanjut antar halaman "Muat lagi"; saat pencarian aktif
   * nomor mengikuti urutan hasil pencarian.
   */
  const detailRowNumbers = useMemo(() => {
    const numbers = new Map<number, number>();
    const perGroup = new Map<string, number>();
    for (const row of detailRows) {
      const next = (perGroup.get(row.kategori) ?? 0) + 1;
      perGroup.set(row.kategori, next);
      numbers.set(row.id, next);
    }
    return numbers;
  }, [detailRows]);

  const watchedDetail = useWatch({ control: editForm.control });
  /**
   * SMK pada baris SMK adalah turunan Kelas 1-3 (bukan angka yang diubah
   * langsung). Baris arsip lama (kelas masih 0, smk gabungan) mempertahankan
   * smk lama sampai kelas mulai diisi — cermin aturan server di PUT
   * /api/daily-reports/:tanggal/details/:institution_id.
   */
  const editSmkDerived =
    editRow?.jenjang === "smk"
      ? (() => {
          const kelasSum =
            n(watchedDetail.kelas_1) +
            n(watchedDetail.kelas_2) +
            n(watchedDetail.kelas_3);
          const beforeKelas =
            n(editRow.rincian?.kelas_1) +
            n(editRow.rincian?.kelas_2) +
            n(editRow.rincian?.kelas_3);
          return kelasSum > 0 || beforeKelas > 0
            ? kelasSum
            : n(editRow.rincian?.smk);
        })()
      : null;
  const editTotal = editRow
    ? DETAIL_KEYS.reduce((sum, key) => {
        // SMK turunan: bila Kelas 1-3 sudah terisi, smk adalah turunan
        // kelas-kelas itu dan tidak ditambah lagi (kelas sudah dijumlah
        // di atas). Bila kelas masih 0 (baris arsip lama), smk adalah
        // gabungan tersimpan dan tetap dihitung — cermin aturan server.
        if (key === "smk" && editSmkDerived !== null) {
          const kelasFilled =
            n(watchedDetail.kelas_1) +
              n(watchedDetail.kelas_2) +
              n(watchedDetail.kelas_3) +
              n(editRow.rincian?.kelas_1) +
              n(editRow.rincian?.kelas_2) +
              n(editRow.rincian?.kelas_3) >
            0;
          return kelasFilled ? sum : sum + editSmkDerived;
        }
        const value = editableFields(editRow).includes(key)
          ? Number(watchedDetail[key] ?? 0)
          : n(editRow.rincian?.[key]);
        return sum + (Number.isFinite(value) ? value : 0);
      }, 0)
    : 0;

  const submitEdit = async (values: DetailFormValues) => {
    if (!editRow || !data) return;
    const body = Object.fromEntries(
      editableFields(editRow).map((key) => [key, values[key]]),
    );
    setEditSaving(true);
    setError(null);
    setFlash(null);
    try {
      // Hari ini tampilannya LIVE: angka rincian dihitung dari baris
      // penerima aktif, jadi ubah baris live-nya (bukan snapshot beku —
      // PUT detail arsip akan 404 bila laporan hari ini belum ada, dan
      // kalaupun ada hasilnya tidak terlihat di tampilan live).
      const result = data.isToday
        ? await api.updateLiveInstitutionDetail(editRow.id, body)
        : await api.updateDailyReportDetail(data.tanggal, editRow.id, body);
      setFlash(
        t("editDetail.success", {
          institution: editRow.nama,
          tanggal: formatShort(data.tanggal),
          total: result.total,
        }),
      );
      setEditRow(null);
      void load(tanggal, bulan);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEditSaving(false);
    }
  };

  /**
   * Nama lembaga selalu berupa tombol yang membuka dialog detail lembaga —
   * baik di tampilan LIVE (hari ini), arsip tersimpan, maupun tanggal
   * carry-forward. Sebelumnya hanya arsip tersimpan yang bisa diklik;
   * di tampilan live nama hanya teks biasa sehingga tidak bisa dibuka
   * dan diedit (mis. Tk Pertiwi tanggal 2 Des 2026). Dialognya sendiri
   * selalu membaca daftar penerima live, jadi bisa dibuka dari tanggal
   * mana pun; per-baris Ubah/Nonaktifkan/Pindah ke Sampah bekerja
   * terhadap data live, dan "Ubah Rincian" memakai endpoint live bila
   * tanggalnya hari ini.
   */
  const namaLembaga = (row: SnapshotInstitution) => (
    <button
      type="button"
      onClick={() => openDetail(row)}
      className="font-semibold text-brand-600 underline-offset-2 hover:underline dark:text-brand-400"
    >
      {row.nama}
    </button>
  );

  const snapshot = data?.snapshot;
  const institusi = snapshot?.institusi ?? [];
  const sekolah = institusi.filter((row) => row.tipe === "sekolah");
  const posyandu = institusi.filter((row) => row.tipe === "posyandu");
  const totalSekolah = sekolah.reduce((sum, row) => sum + n(row.total), 0);
  const totalPosyandu = posyandu.reduce((sum, row) => sum + n(row.total), 0);

  const kategori = useMemo(() => {
    const json = snapshot?.kategori_json ?? {};
    const entries = GRUP_URUTAN.filter((key) => json[key] !== undefined).map(
      (key) => ({ key, label: GRUP_LABELS[key], nilai: n(json[key]) }),
    );
    if (entries.length > 0) return entries;
    return GRUP_URUTAN.map((key) => ({
      key,
      label: GRUP_LABELS[key],
      nilai: n(snapshot?.totals?.[key]),
    }));
  }, [snapshot]);

  const calendarCells = useMemo(
    () =>
      buildCalendar(
        data?.calendar.bulan ?? bulan,
        tanggal,
        today,
        data?.calendar.dates ?? [],
      ),
    [data, bulan, tanggal, today],
  );

  const simpan = async (target: string, label: string) => {
    setSaving(true);
    setError(null);
    setFlash(null);
    try {
      const result = await api.saveDailyReport({ tanggal: target });
      setFlash(
        `${label} berhasil. Total ${result.total} penerima manfaat untuk ${formatShort(target)}.`,
      );
      if (target === tanggal) {
        setBulan(target.slice(0, 7));
      }
      void load(tanggal, bulan);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const cetakPdf = () => {
    if (!data) return;
    const profile = data.profile as Record<string, unknown> | null;
    const nama = String(profile?.nama ?? "SPPG Samarang");
    const rows = institusi
      .map(
        (row, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${esc(row.nama)}</td>
          <td>${esc(row.tipe)}</td>
          <td>${row.jenjang ? esc(JENJANG_LABEL[row.jenjang] ?? row.jenjang) : "-"}</td>
          <td class="right">${n(row.rincian?.tk_paud) || "-"}</td>
          <td class="right">${n(row.rincian?.kelas_1) || "-"}</td>
          <td class="right">${n(row.rincian?.kelas_2) || "-"}</td>
          <td class="right">${n(row.rincian?.kelas_3) || "-"}</td>
          <td class="right">${n(row.rincian?.kelas_4) || "-"}</td>
          <td class="right">${n(row.rincian?.kelas_5) || "-"}</td>
          <td class="right">${n(row.rincian?.kelas_6) || "-"}</td>
          <td class="right">${n(row.rincian?.smk) || "-"}</td>
          <td class="right">${n(row.rincian?.guru) || "-"}</td>
          <td class="right">${n(row.rincian?.balita) || "-"}</td>
          <td class="right">${n(row.rincian?.bumil) || "-"}</td>
          <td class="right">${n(row.rincian?.busui) || "-"}</td>
          <td class="right">${n(row.rincian?.kader) || "-"}</td>
          <td class="right"><strong>${n(row.total)}</strong></td>
        </tr>`,
      )
      .join("");

    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
<title>Data Penerima Manfaat ${data.tanggal}</title>
<style>
@page { size: A4 landscape; margin: 10mm; }
* { box-sizing: border-box; }
body { font-family: Arial, sans-serif; font-size: 8pt; color: #1f2937; margin: 0; }
.head { border-bottom: 2pt solid #059669; padding-bottom: 6pt; margin-bottom: 8pt; }
.org { font-size: 13pt; font-weight: bold; color: #065f46; }
.addr { font-size: 8pt; color: #6b7280; }
.title { font-size: 11pt; font-weight: bold; margin: 8pt 0 2pt; }
.meta { font-size: 8pt; color: #4b5563; margin-bottom: 8pt; }
table { width: 100%; border-collapse: collapse; }
th { background: #ecfdf5; color: #065f46; border: 0.5pt solid #a7f3d0; padding: 3pt; font-size: 7pt; }
td { border: 0.5pt solid #e5e7eb; padding: 3pt; font-size: 7.5pt; }
td.right, th.right { text-align: right; }
tfoot td { background: #f3f4f6; font-weight: bold; }
.footer { margin-top: 10pt; border-top: 0.5pt solid #d1d5db; padding-top: 4pt; font-size: 7pt; color: #9ca3af; }
</style></head><body>
<div class="head"><div class="org">${esc(nama)}</div>
<div class="addr">${esc(String(profile?.alamat ?? "Kecamatan Samarang, Kabupaten Garut"))}</div></div>
<div class="title">Data Penerima Manfaat</div>
<div class="meta">Tanggal: <strong>${formatLong(data.tanggal)}</strong> · Total: <strong>${snapshot?.total ?? 0} orang</strong> · Sumber: ${data.isToday ? "LIVE" : esc(data.report?.sumber_label ?? "ARSIP")}</div>
<table><thead><tr><th>No</th><th>Nama Lembaga</th><th>Tipe</th><th>Jenjang</th>
<th class="right">TK/PAUD</th><th class="right">K1</th><th class="right">K2</th><th class="right">K3</th>
<th class="right">K4</th><th class="right">K5</th><th class="right">K6</th><th class="right">SMK</th>
<th class="right">Guru</th><th class="right">Balita</th><th class="right">Bumil</th><th class="right">Busui</th>
<th class="right">Kader</th><th class="right">Jumlah</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="footer">Dicetak pada ${new Date().toLocaleString("id-ID")} · ${esc(nama)}</div>
</body></html>`;

    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div>
      <PageMeta
        title="Data Penerima Manfaat"
        description="Rekap data penerima manfaat harian SPPG Samarang"
      />

      <AlertBanner message={error} />
      {flash && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-500/10 dark:text-green-300">
          {flash}
        </div>
      )}

      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-white/90">
            {String(
              (data?.profile as Record<string, unknown> | null)?.nama ??
                "SPPG Samarang",
            )}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {formatLong(data?.tanggal ?? tanggal)}
            {Boolean(
              (data?.profile as Record<string, unknown> | null)?.kecamatan,
            ) &&
              ` · Kec. ${String(
                (data?.profile as Record<string, unknown> | null)?.kecamatan,
              )}, ${String(
                (data?.profile as Record<string, unknown> | null)?.kabupaten,
              )}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            size="sm"
            variant="light"
            color={data?.isToday ? "success" : "warning"}
          >
            {data?.isToday ? "LIVE" : "ARSIP"}
          </Badge>
          <input
            type="date"
            max={today}
            value={tanggal}
            onChange={(event) => {
              const value = event.target.value;
              if (!value || value > today) return;
              setTanggal(value);
              setBulan(value.slice(0, 7));
            }}
            className="h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 shadow-theme-xs dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTanggal(today);
              setBulan(today.slice(0, 7));
              setTanggalSimpan(today);
            }}
          >
            Hari Ini
          </Button>
          <Button size="sm" variant="outline" onClick={cetakPdf}>
            Cetak PDF
          </Button>
        </div>
      </div>

      {loading && !data && <LoadingState />}

      {loading && data && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400"
        >
          <Spinner className="size-4" />
          <span>{t("loading")}</span>
        </div>
      )}

      {data?.noData && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
          Belum ada data tersimpan untuk tanggal ini dan tidak ada data
          sebelumnya yang dapat ditampilkan.
        </div>
      )}

      {data?.fallbackDate && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          Tidak ada data tersimpan untuk tanggal{" "}
          {formatShort(data.tanggal)}. Menampilkan data terakhir tanggal{" "}
          {formatShort(data.fallbackDate)} (carry-forward).
        </div>
      )}

      {data?.isToday && data.savedToday && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-500/10 dark:text-green-300">
          Data hari ini sudah tersimpan sebagai{" "}
          <strong>{String(data.savedToday.sumber_label ?? "-")}</strong> pada{" "}
          {data.savedToday.saved_at
            ? new Date(data.savedToday.saved_at).toLocaleString("id-ID")
            : "-"}
          . Menyimpan ulang akan memperbarui data (tidak membuat baris ganda).
        </div>
      )}

      {data?.isToday && !data.savedToday && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          Data hari ini belum disimpan ke riwayat. Periksa angka lalu klik{" "}
          <strong>Simpan Data Hari Ini</strong>.
        </div>
      )}

      {data && !data.isToday && data.report && !data.fallbackDate && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-500/10 dark:text-green-300">
          Menampilkan data arsip tanggal {formatShort(data.tanggal)} yang
          tersimpan sebagai <strong>{String(data.report.sumber_label ?? "-")}</strong> pada{" "}
          {data.report.saved_at
            ? new Date(data.report.saved_at).toLocaleString("id-ID")
            : "-"}
          . {t("archiveEditHint")}
        </div>
      )}

      {data && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(320px,1.15fr)]">
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Sekolah
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {sekolah.length} lembaga · {totalSekolah} penerima
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-center font-semibold text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">
                      <th className="px-2 py-2">No</th>
                      <th className="min-w-48 px-2 py-2 text-left">
                        Nama Sekolah
                      </th>
                      <th className="px-2 py-2">TK/PAUD</th>
                      {[1, 2, 3, 4, 5, 6].map((kelas) => (
                        <th key={kelas} className="px-2 py-2">
                          K{kelas}
                        </th>
                      ))}
                      <th className="px-2 py-2">SMK</th>
                      <th className="px-2 py-2">Guru</th>
                      <th className="px-2 py-2">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sekolah.length === 0 && (
                      <tr>
                        <td
                          colSpan={12}
                          className="px-3 py-5 text-center text-gray-500 dark:text-gray-400"
                        >
                          Belum ada data sekolah.
                        </td>
                      </tr>
                    )}
                    {sekolah.map((row, index) => (
                      <tr
                        key={row.id}
                        className="border-b border-gray-100 text-center last:border-0 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-white/5"
                      >
                        <td className="px-2 py-2 text-gray-600 dark:text-gray-300">
                          {index + 1}
                        </td>
                        <td className="px-2 py-2 text-left">
                          {namaLembaga(row)}
                          {row.jenjang && (
                            <Badge
                              size="sm"
                              variant="light"
                              color="info"
                              className="ml-1.5"
                            >
                              {JENJANG_LABEL[row.jenjang] ?? row.jenjang}
                            </Badge>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {row.jenjang === "tk_paud"
                            ? dash(row.rincian?.tk_paud)
                            : "-"}
                        </td>
                        {[1, 2, 3, 4, 5, 6].map((kelas) => (
                          <td key={kelas} className="px-2 py-2">
                            {row.jenjang === "sd" || row.jenjang === "smk"
                              ? dash(row.rincian?.[`kelas_${kelas}`])
                              : "-"}
                          </td>
                        ))}
                        <td className="px-2 py-2">
                          {row.jenjang === "smk" ? dash(row.rincian?.smk) : "-"}
                        </td>
                        <td className="px-2 py-2">
                          {dash(row.rincian?.guru)}
                        </td>
                        <td className="px-2 py-2 font-bold text-gray-800 dark:text-white/90">
                          {n(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 bg-gray-50 text-center font-bold text-gray-800 dark:border-gray-700 dark:bg-white/5 dark:text-white/90">
                      <td colSpan={2} className="px-2 py-2 text-left">
                        JUMLAH SEKOLAH
                      </td>
                      <td className="px-2 py-2">
                        {dash(
                          sekolah.reduce(
                            (sum, row) => sum + n(row.rincian?.tk_paud),
                            0,
                          ),
                        )}
                      </td>
                      {[1, 2, 3, 4, 5, 6].map((kelas) => (
                        <td key={kelas} className="px-2 py-2">
                          {dash(
                            sekolah.reduce(
                              (sum, row) =>
                                sum + n(row.rincian?.[`kelas_${kelas}`]),
                              0,
                            ),
                          )}
                        </td>
                      ))}
                      <td className="px-2 py-2">
                        {dash(
                          sekolah.reduce(
                            (sum, row) => sum + n(row.rincian?.smk),
                            0,
                          ),
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {dash(
                          sekolah.reduce(
                            (sum, row) => sum + n(row.rincian?.guru),
                            0,
                          ),
                        )}
                      </td>
                      <td className="px-2 py-2">{totalSekolah}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Posyandu
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {posyandu.length} posyandu · {totalPosyandu} penerima
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-center font-semibold text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">
                      <th className="px-2 py-2">No</th>
                      <th className="min-w-48 px-2 py-2 text-left">
                        Nama Posyandu
                      </th>
                      <th className="px-2 py-2">Balita</th>
                      <th className="px-2 py-2">Bumil</th>
                      <th className="px-2 py-2">Busui</th>
                      <th className="px-2 py-2">Kader</th>
                      <th className="px-2 py-2">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posyandu.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-3 py-5 text-center text-gray-500 dark:text-gray-400"
                        >
                          Belum ada data posyandu.
                        </td>
                      </tr>
                    )}
                    {posyandu.map((row, index) => (
                      <tr
                        key={row.id}
                        className="border-b border-gray-100 text-center last:border-0 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-white/5"
                      >
                        <td className="px-2 py-2 text-gray-600 dark:text-gray-300">
                          {index + 1}
                        </td>
                        <td className="px-2 py-2 text-left">
                          {namaLembaga(row)}
                          <Badge
                            size="sm"
                            variant="light"
                            color="success"
                            className="ml-1.5"
                          >
                            Posyandu
                          </Badge>
                        </td>
                        <td className="px-2 py-2">{dash(row.rincian?.balita)}</td>
                        <td className="px-2 py-2">{dash(row.rincian?.bumil)}</td>
                        <td className="px-2 py-2">{dash(row.rincian?.busui)}</td>
                        <td className="px-2 py-2">{dash(row.rincian?.kader)}</td>
                        <td className="px-2 py-2 font-bold text-gray-800 dark:text-white/90">
                          {n(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 bg-gray-50 text-center font-bold text-gray-800 dark:border-gray-700 dark:bg-white/5 dark:text-white/90">
                      <td colSpan={2} className="px-2 py-2 text-left">
                        JUMLAH POSYANDU
                      </td>
                      <td className="px-2 py-2">
                        {dash(
                          posyandu.reduce(
                            (sum, row) => sum + n(row.rincian?.balita),
                            0,
                          ),
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {dash(
                          posyandu.reduce(
                            (sum, row) => sum + n(row.rincian?.bumil),
                            0,
                          ),
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {dash(
                          posyandu.reduce(
                            (sum, row) => sum + n(row.rincian?.busui),
                            0,
                          ),
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {dash(
                          posyandu.reduce(
                            (sum, row) => sum + n(row.rincian?.kader),
                            0,
                          ),
                        )}
                      </td>
                      <td className="px-2 py-2">{totalPosyandu}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                    Total Penerima Manfaat
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-gray-800 dark:text-white/90">
                    {snapshot?.total ?? 0} orang
                  </p>
                </div>
                <p className="text-right text-xs text-gray-500 dark:text-gray-400">
                  {institusi.length} lembaga
                  <br />
                  {formatShort(data.tanggal)}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Jenis Kelamin (Aktif)
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {formatShort(data.tanggal)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4 p-4 text-center">
                <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Laki-laki
                  </p>
                  <p className="text-2xl font-extrabold text-blue-600">
                    {data.gender.laki}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Perempuan
                  </p>
                  <p className="text-2xl font-extrabold text-pink-700">
                    {data.gender.perempuan}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Kalender
                </h2>
                <div className="flex gap-1">
                  <Button
                    size="icon-xs"
                    variant="outline"
                    onClick={() => setBulan(shiftMonth(bulan, -1))}
                  >
                    ‹
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="outline"
                    onClick={() => setBulan(shiftMonth(bulan, 1))}
                  >
                    ›
                  </Button>
                </div>
              </div>
              <div className="p-4">
                <p className="mb-2 text-center text-sm font-bold text-gray-700 dark:text-gray-200">
                  {monthLabel(data.calendar.bulan ?? bulan)}
                </p>
                <div className="grid grid-cols-7 gap-1">
                  {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map(
                    (day) => (
                      <div
                        key={day}
                        className="py-1 text-center text-[0.65rem] font-bold text-gray-400"
                      >
                        {day}
                      </div>
                    ),
                  )}
                  {calendarCells.map((cell, index) =>
                    cell === null ? (
                      <div key={`empty-${index}`} />
                    ) : (
                      <button
                        key={cell.tanggal}
                        type="button"
                        disabled={cell.isFuture}
                        onClick={() => {
                          setTanggal(cell.tanggal);
                          setBulan(cell.tanggal.slice(0, 7));
                        }}
                        className={[
                          "relative flex h-8 items-center justify-center rounded-lg text-xs transition-colors",
                          cell.isSelected
                            ? "bg-brand-600 font-bold text-white"
                            : cell.isFuture
                              ? "cursor-not-allowed text-gray-300 dark:text-gray-600"
                              : cell.isToday
                                ? "font-bold text-brand-600 ring-2 ring-inset ring-brand-500 dark:text-brand-400"
                                : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10",
                        ].join(" ")}
                      >
                        {cell.hari}
                        {cell.hasReport && (
                          <span
                            className={[
                              "absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full",
                              cell.isSelected ? "bg-white" : "bg-green-500",
                            ].join(" ")}
                          />
                        )}
                      </button>
                    ),
                  )}
                </div>
                <div className="mt-3 flex items-center gap-4 text-[0.65rem] text-gray-500 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-green-500" />{" "}
                    Tersimpan
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full border-2 border-brand-500" />{" "}
                    Hari ini
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Rekap Kategori
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {formatShort(data.tanggal)}
                </span>
              </div>
              <div className="p-4">
                {kategori.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between border-b border-dashed border-gray-200 py-1.5 text-sm last:border-0 dark:border-gray-700"
                  >
                    <span className="text-gray-600 dark:text-gray-300">
                      {item.label}
                    </span>
                    <span className="font-bold text-gray-800 tabular-nums dark:text-white/90">
                      {item.nilai}
                    </span>
                  </div>
                ))}
                <div className="mt-3 flex items-center justify-between rounded-lg bg-green-50 px-3 py-2.5 dark:bg-green-500/15">
                  <span className="text-sm font-bold text-green-800 dark:text-green-300">
                    TOTAL
                  </span>
                  <span className="text-2xl font-extrabold text-green-700 dark:text-green-200">
                    {snapshot?.total ?? 0}
                  </span>
                </div>
                <div className="mt-4 space-y-2">
                  <Button
                    className="w-full"
                    disabled={saving}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Simpan data penerima manfaat hari ini? Total ${snapshot?.total ?? 0} orang.`,
                        )
                      ) {
                        simpan(today, "Data hari ini");
                      }
                    }}
                  >
                    Simpan Data Hari Ini
                  </Button>
                  <p className="text-center text-[0.7rem] text-gray-500 dark:text-gray-400">
                    Tombol ini selalu menyimpan data LIVE hari ini, bukan
                    tanggal arsip yang sedang dilihat.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Simpan untuk Tanggal Tertentu
                </h2>
              </div>
              <div className="space-y-3 p-4">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Menyimpan data LIVE saat ini sebagai tanggal pilihan
                  (misalnya tanggal terlewat).
                </p>
                <input
                  type="date"
                  max={today}
                  value={tanggalSimpan}
                  onChange={(event) => setTanggalSimpan(event.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                />
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={saving || !tanggalSimpan || tanggalSimpan > today}
                  onClick={() =>
                    simpan(tanggalSimpan, `Data ${formatShort(tanggalSimpan)}`)
                  }
                >
                  Simpan untuk Tanggal Ini
                </Button>
                <p className="text-[0.7rem] text-gray-500 dark:text-gray-400">
                  Tanggal tidak boleh melebihi hari ini.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={editRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditRow(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("editDetail.title")}</DialogTitle>
            <DialogDescription>
              {editRow
                ? t("editDetail.description", {
                    institution: editRow.nama,
                    tanggal: formatShort(data?.tanggal ?? tanggal),
                  })
                : null}
            </DialogDescription>
          </DialogHeader>
          {editRow && (
            <form
              onSubmit={editForm.handleSubmit(submitEdit)}
              className="space-y-4"
            >
              {data?.isToday && (
                <p className="rounded-lg bg-blue-50 px-3 py-2.5 text-xs text-blue-800 dark:bg-blue-500/10 dark:text-blue-300">
                  {t("editDetail.liveHint")}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                {editableFields(editRow).map((key) => {
                  const error = editForm.formState.errors[key];
                  return (
                    <Field key={key}>
                      <FieldLabel>{t(`fields.${key}`)}</FieldLabel>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        {...editForm.register(key)}
                        aria-invalid={Boolean(error)}
                      />
                      <FieldError errors={[error]} />
                    </Field>
                  );
                })}
              </div>
              {editSmkDerived !== null && (
                <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-white/5">
                  <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">
                    {t("editDetail.smkCalculated")}
                  </span>
                  <span className="text-lg font-extrabold text-gray-800 tabular-nums dark:text-white/90">
                    {editSmkDerived}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between rounded-lg bg-green-50 px-3 py-2.5 dark:bg-green-500/15">
                <span className="text-sm font-bold text-green-800 dark:text-green-300">
                  {t("editDetail.total")}
                </span>
                <span className="text-2xl font-extrabold text-green-700 dark:text-green-200">
                  {editTotal}
                </span>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditRow(null)}
                >
                  {t("editDetail.cancel")}
                </Button>
                <Button type="submit" disabled={editSaving}>
                  {t("editDetail.save")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={detailRow !== null}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
      >
        <DialogContent className="sm:max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detailRow?.nama}</DialogTitle>
            <DialogDescription>
              {detailRow
                ? t("detail.description", {
                    institution: detailRow.nama,
                    tanggal: formatShort(data?.tanggal ?? tanggal),
                  })
                : null}
            </DialogDescription>
          </DialogHeader>
          {detailRow && (
            <div className="space-y-4">
              <div className="rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-white/5">
                <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                  {t("detail.summary")}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
                  {DETAIL_KEYS.filter(
                    (key) => n(detailRow.rincian?.[key]) > 0,
                  ).map((key) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="text-gray-500 dark:text-gray-400">
                        {t(`fields.${key}`)}
                      </span>
                      <span className="font-bold text-gray-800 tabular-nums dark:text-white/90">
                        {n(detailRow.rincian?.[key])}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-bold text-gray-700 dark:text-gray-200">
                      {t("detail.total")}
                    </span>
                    <span className="font-extrabold text-gray-800 tabular-nums dark:text-white/90">
                      {n(detailRow.total)}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-[0.7rem] text-gray-500 dark:text-gray-400">
                  {t(data?.isToday ? "detail.liveNoteToday" : "detail.liveNote")}
                </p>
              </div>

              {detailNotice && (
                <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-500/10 dark:text-green-300">
                  {detailNotice}
                </div>
              )}

              <div>
                <InputGroup className="h-10 w-full">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon className="size-5 text-gray-400" />
                  </InputGroupAddon>
                  <InputGroupInput
                    type="text"
                    value={detailSearch}
                    placeholder={t("detail.searchPlaceholder")}
                    aria-label={t("detail.searchPlaceholder")}
                    onChange={(event) => setDetailSearch(event.target.value)}
                  />
                  {detailSearch !== "" && (
                    <InputGroupAddon align="inline-end">
                      <button
                        type="button"
                        aria-label={t("detail.clearSearch")}
                        onClick={() => setDetailSearch("")}
                        className="rounded-full p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white"
                      >
                        <XIcon className="size-4" />
                      </button>
                    </InputGroupAddon>
                  )}
                </InputGroup>
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                  {t("detail.filters.autoCheckedHint")}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
                      {t("detail.filters.kategori")}
                    </span>
                    <div className="space-y-2 rounded-[10px] border border-gray-300 bg-white px-3 py-2.5 dark:border-gray-700 dark:bg-gray-900">
                      {(detailFilterOptions?.kategori ?? []).map((kode) => (
                        <label
                          key={kode}
                          className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200"
                        >
                          <Checkbox
                            aria-label={kategoriLabel(kode)}
                            checked={detailFilter.kategori.includes(kode)}
                            onCheckedChange={(checked) =>
                              toggleDetailFilterList(
                                "kategori",
                                kode,
                                checked === true,
                              )
                            }
                          />
                          {kategoriLabel(kode)}
                        </label>
                      ))}
                    </div>
                  </div>
                  {detailFilterOptions &&
                    detailFilterOptions.kelas.length > 0 && (
                      <div>
                        <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">
                          {t("detail.filters.kelas")}
                        </span>
                        <div className="space-y-2 rounded-[10px] border border-gray-300 bg-white px-3 py-2.5 dark:border-gray-700 dark:bg-gray-900">
                          {detailFilterOptions.kelas.map((kelas) => (
                            <label
                              key={kelas}
                              className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200"
                            >
                              <Checkbox
                                aria-label={t("detail.kelas", { kelas })}
                                checked={detailFilter.kelas.includes(
                                  String(kelas),
                                )}
                                onCheckedChange={(checked) =>
                                  toggleDetailFilterList(
                                    "kelas",
                                    String(kelas),
                                    checked === true,
                                  )
                                }
                              />
                              {t("detail.kelas", { kelas })}
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  <div>
                    <label
                      htmlFor="detail-filter-jenis-kelamin"
                      className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400"
                    >
                      {t("detail.filters.jenisKelamin")}
                    </label>
                    <select
                      id="detail-filter-jenis-kelamin"
                      className={selectClass}
                      value={detailFilter.jenis_kelamin}
                      onChange={(event) =>
                        setDetailFilter((prev) => ({
                          ...prev,
                          jenis_kelamin: event.target.value,
                        }))
                      }
                    >
                      <option value="">
                        {t("detail.filters.allJenisKelamin")}
                      </option>
                      <option value="L">{t("detail.filters.male")}</option>
                      <option value="P">
                        {t("detail.filters.female")}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="detail-filter-status"
                      className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400"
                    >
                      {t("detail.filters.status")}
                    </label>
                    <select
                      id="detail-filter-status"
                      className={selectClass}
                      value={detailFilter.status}
                      onChange={(event) =>
                        setDetailFilter((prev) => ({
                          ...prev,
                          status: event.target.value,
                        }))
                      }
                    >
                      <option value="">
                        {t("detail.filters.allStatus")}
                      </option>
                      <option value="aktif">
                        {t("detail.status.aktif")}
                      </option>
                      <option value="non_aktif">
                        {t("detail.status.non_aktif")}
                      </option>
                      <option value="pindah">
                        {t("detail.status.pindah")}
                      </option>
                      <option value="lulus">
                        {t("detail.status.lulus")}
                      </option>
                    </select>
                  </div>
                </div>
                <div className="mt-2 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={isDetailFilterDefault}
                    onClick={resetDetailFilter}
                  >
                    {t("detail.filters.reset")}
                  </Button>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-gray-800 dark:text-white/90">
                    {t("detail.listTitle")}
                  </h3>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {t("detail.showing", {
                      shown: detailRows.length,
                      total: detailTotal,
                    })}
                  </span>
                </div>
                {detailRows.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                      <Checkbox
                        aria-label={t("detail.bulkDeactivate.selectAll")}
                        checked={
                          detailRows.length > 0 &&
                          detailSelectedIds.size === detailRows.length
                        }
                        indeterminate={
                          detailSelectedIds.size > 0 &&
                          detailSelectedIds.size < detailRows.length
                        }
                        onCheckedChange={(checked) =>
                          toggleDetailAll(checked === true)
                        }
                      />
                      {t("detail.bulkDeactivate.selectAll")}
                    </label>
                    {detailSelectedIds.size > 0 && (
                      <Button
                        type="button"
                        size="xs"
                        className="bg-amber-600 text-white hover:bg-amber-700"
                        onClick={openDetailBulkDeactivate}
                      >
                        {t("detail.bulkDeactivate.button", {
                          count: detailSelectedIds.size,
                        })}
                      </Button>
                    )}
                  </div>
                )}
                <div className="mt-2 custom-scrollbar max-h-[45vh] space-y-4 overflow-y-auto pe-1">
                  {detailLoading && detailRows.length === 0 && <LoadingState />}
                  {detailError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
                      {detailError}
                    </div>
                  )}
                  {!detailLoading &&
                    detailRows.length === 0 &&
                    !detailError && (
                      <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                        {detailQuery
                          ? t("detail.searchEmpty", { query: detailQuery })
                          : !isDetailFilterDefault
                            ? t("detail.filters.empty")
                            : t("detail.empty")}
                      </p>
                    )}
                  {detailGroups.map(([kode, rows]) => (
                    <div key={kode}>
                      <div className="flex items-center justify-between border-b border-gray-200 pb-1 dark:border-gray-700">
                        <span className="text-sm font-bold text-gray-800 dark:text-white/90">
                          {kategoriLabel(kode)}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {t("detail.groupCount", { count: rows.length })}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[600px] text-sm">
                          <thead>
                            <tr className="border-b border-gray-200 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
                              <th className="w-8 py-2 pe-2">
                                <span className="sr-only">
                                  {t("detail.bulkDeactivate.selectRow")}
                                </span>
                              </th>
                              <th className="w-10 py-2 pe-2 text-start font-semibold tabular-nums">
                                {t("detail.table.no")}
                              </th>
                              <th className="py-2 pe-2 text-start font-semibold">
                                {t("detail.table.nama")}
                              </th>
                              <th className="py-2 pe-2 text-start font-semibold">
                                {t("detail.table.kategori")}
                              </th>
                              <th className="py-2 pe-2 text-start font-semibold">
                                {t("detail.table.kelas")}
                              </th>
                              <th className="py-2 pe-2 text-start font-semibold">
                                {t("detail.table.status")}
                              </th>
                              <th className="py-2 text-end font-semibold">
                                {t("detail.table.aksi")}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((row) => (
                              <tr
                                key={row.id}
                                className="border-b border-gray-100 dark:border-gray-800"
                              >
                                <td className="py-2 pe-2">
                                  <Checkbox
                                    aria-label={t(
                                      "detail.bulkDeactivate.selectRow",
                                      { nama: row.nama },
                                    )}
                                    checked={detailSelectedIds.has(row.id)}
                                    onCheckedChange={(checked) =>
                                      toggleDetailSelection(
                                        row.id,
                                        checked === true,
                                      )
                                    }
                                  />
                                </td>
                                <td className="py-2 pe-2 text-gray-500 tabular-nums dark:text-gray-400">
                                  {detailRowNumbers.get(row.id) ?? "—"}
                                </td>
                                <td className="py-2 pe-2 font-medium text-gray-800 dark:text-white/90">
                                  {row.nama}
                                </td>
                                <td className="py-2 pe-2 text-gray-500 dark:text-gray-400">
                                  {kategoriLabel(row.kategori)}
                                </td>
                                <td className="py-2 pe-2 text-gray-500 tabular-nums dark:text-gray-400">
                                  {row.kelas ?? "—"}
                                </td>
                                <td className="py-2 pe-2">
                                  <Badge
                                    size="sm"
                                    variant="light"
                                    color={
                                      row.status === "aktif"
                                        ? "success"
                                        : row.status === "non_aktif"
                                          ? "error"
                                          : "warning"
                                    }
                                  >
                                    {statusLabel(row.status)}
                                  </Badge>
                                </td>
                                <td className="py-2">
                                  <div className="flex justify-end gap-1.5">
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      disabled={rowBusyId !== null}
                                      onClick={() => openEditBeneficiary(row)}
                                    >
                                      {t("detail.row.edit")}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      disabled={rowBusyId !== null}
                                      onClick={() =>
                                        void toggleBeneficiaryStatus(row)
                                      }
                                    >
                                      {row.status === "aktif"
                                        ? t("detail.row.deactivate")
                                        : t("detail.row.activate")}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="destructive"
                                      disabled={rowBusyId !== null}
                                      onClick={() =>
                                        openDeleteBeneficiary(row)
                                      }
                                    >
                                      {t("detail.row.delete")}
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                  {detailRows.length > 0 && detailRows.length < detailTotal && (
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={detailLoading}
                      onClick={loadMoreDetail}
                    >
                      {t("detail.loadMore")}
                    </Button>
                  )}
                  {detailLoading && detailRows.length > 0 && (
                    <p className="flex items-center justify-center gap-2 py-1 text-center text-xs text-gray-500 dark:text-gray-400">
                      <Spinner className="size-3.5" />
                      {t("detail.loading")}
                    </p>
                  )}
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDetail}>
                  {t("detail.close")}
                </Button>
                {/* Ubah Rincian hanya untuk arsip tersimpan dan tampilan
                    live: di tanggal carry-forward (tanpa laporan) tidak
                    ada snapshot tanggal itu yang bisa diubah, dan
                    mengubah angka live dari tanggal lama akan
                    membingungkan — ubah per baris tetap tersedia. */}
                {(data?.isToday || isArchiveSaved) && (
                  <Button type="button" onClick={openEditFromDetail}>
                    {t("detail.edit")}
                  </Button>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={editBeneficiary !== null}
        onOpenChange={(open) => {
          if (!open) setEditBeneficiary(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("detail.editBeneficiary.title")}</DialogTitle>
            <DialogDescription>
              {editBeneficiary
                ? t("detail.editBeneficiary.description", {
                    nama: editBeneficiary.nama,
                    institution: detailRow?.nama ?? "",
                  })
                : null}
            </DialogDescription>
          </DialogHeader>
          {editBeneficiary && (
            <div className="space-y-4">
              {editBeneficiaryError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
                  {editBeneficiaryError}
                </div>
              )}
              <Field>
                <FieldLabel htmlFor="edit-beneficiary-nama">
                  {t("detail.editBeneficiary.nama")}
                </FieldLabel>
                <Input
                  id="edit-beneficiary-nama"
                  value={editBeneficiaryForm.nama}
                  onChange={(event) =>
                    setEditBeneficiaryForm((prev) => ({
                      ...prev,
                      nama: event.target.value,
                    }))
                  }
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field>
                  <FieldLabel htmlFor="edit-beneficiary-kategori">
                    {t("detail.editBeneficiary.kategori")}
                  </FieldLabel>
                  <select
                    id="edit-beneficiary-kategori"
                    className={selectClass}
                    value={editBeneficiaryForm.kategori}
                    onChange={(event) =>
                      setEditBeneficiaryForm((prev) => ({
                        ...prev,
                        kategori: event.target.value,
                      }))
                    }
                  >
                    {(categoryOptions?.penerima ?? []).map((item) => (
                      <option key={item.kode} value={item.kode}>
                        {item.nama}
                      </option>
                    ))}
                  </select>
                </Field>
                {KELAS_KATEGORI.includes(editBeneficiaryForm.kategori) && (
                  <Field>
                    <FieldLabel htmlFor="edit-beneficiary-kelas">
                      {t("detail.editBeneficiary.kelas")}
                    </FieldLabel>
                    <Input
                      id="edit-beneficiary-kelas"
                      type="number"
                      min={1}
                      max={12}
                      inputMode="numeric"
                      value={editBeneficiaryForm.kelas}
                      onChange={(event) =>
                        setEditBeneficiaryForm((prev) => ({
                          ...prev,
                          kelas: event.target.value,
                        }))
                      }
                    />
                  </Field>
                )}
              </div>
              <Field>
                <FieldLabel htmlFor="edit-beneficiary-status">
                  {t("detail.editBeneficiary.status")}
                </FieldLabel>
                <select
                  id="edit-beneficiary-status"
                  className={selectClass}
                  value={editBeneficiaryForm.status}
                  onChange={(event) =>
                    setEditBeneficiaryForm((prev) => ({
                      ...prev,
                      status: event.target.value,
                    }))
                  }
                >
                  <option value="aktif">{t("detail.status.aktif")}</option>
                  <option value="non_aktif">
                    {t("detail.status.non_aktif")}
                  </option>
                  <option value="pindah">{t("detail.status.pindah")}</option>
                  <option value="lulus">{t("detail.status.lulus")}</option>
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-beneficiary-alasan">
                  {t("detail.editBeneficiary.alasan")}
                </FieldLabel>
                <Textarea
                  id="edit-beneficiary-alasan"
                  value={editBeneficiaryForm.alasan}
                  onChange={(event) =>
                    setEditBeneficiaryForm((prev) => ({
                      ...prev,
                      alasan: event.target.value,
                    }))
                  }
                  placeholder={t("detail.editBeneficiary.alasanPlaceholder")}
                />
              </Field>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditBeneficiary(null)}
                >
                  {t("detail.editBeneficiary.cancel")}
                </Button>
                <Button
                  type="button"
                  disabled={editBeneficiarySaving}
                  onClick={() => void submitEditBeneficiary()}
                >
                  {editBeneficiarySaving
                    ? t("detail.editBeneficiary.saving")
                    : t("detail.editBeneficiary.save")}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteBeneficiaryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteBeneficiaryTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("detail.deleteBeneficiary.title")}</DialogTitle>
            <DialogDescription>
              {deleteBeneficiaryTarget
                ? t("detail.deleteBeneficiary.confirm", {
                    nama: deleteBeneficiaryTarget.nama,
                  })
                : null}
            </DialogDescription>
          </DialogHeader>
          {deleteBeneficiaryTarget && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {t("detail.deleteBeneficiary.warning")}
              </p>
              {deleteBeneficiaryError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
                  {deleteBeneficiaryError}
                </div>
              )}
              <Field>
                <FieldLabel htmlFor="delete-beneficiary-alasan">
                  {t("detail.deleteBeneficiary.reason")}
                </FieldLabel>
                <Textarea
                  id="delete-beneficiary-alasan"
                  value={deleteBeneficiaryReason}
                  onChange={(event) =>
                    setDeleteBeneficiaryReason(event.target.value)
                  }
                  placeholder={t("detail.deleteBeneficiary.reasonPlaceholder")}
                />
              </Field>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteBeneficiaryTarget(null)}
                >
                  {t("detail.deleteBeneficiary.cancel")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={
                    deleteBeneficiarySaving || !deleteBeneficiaryReason.trim()
                  }
                  onClick={() => void confirmDeleteBeneficiary()}
                >
                  {deleteBeneficiarySaving
                    ? t("detail.deleteBeneficiary.deleting")
                    : t("detail.deleteBeneficiary.confirmButton")}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={detailBulkDeactivateOpen}
        onOpenChange={(open) => {
          if (!open) setDetailBulkDeactivateOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("detail.bulkDeactivate.title")}</DialogTitle>
            <DialogDescription>
              {t("detail.bulkDeactivate.description", {
                count: detailDeactivateTargets.length,
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-700 dark:bg-white/3">
              <p className="text-xs font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                {t("detail.bulkDeactivate.selectedTitle")}
              </p>
              <ul className="mt-1 list-disc space-y-0.5 ps-5 font-medium text-gray-800 dark:text-white/90">
                {detailDeactivateTargets.slice(0, 5).map((row) => (
                  <li key={row.id}>{row.nama}</li>
                ))}
              </ul>
              {detailDeactivateTargets.length > 5 && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {t("detail.bulkDeactivate.andMore", {
                    count: detailDeactivateTargets.length - 5,
                  })}
                </p>
              )}
            </div>
            <Field>
              <FieldLabel htmlFor="detail-bulk-deactivate-alasan">
                {t("detail.bulkDeactivate.reason")}
              </FieldLabel>
              <Textarea
                id="detail-bulk-deactivate-alasan"
                value={detailBulkDeactivateReason}
                onChange={(event) =>
                  setDetailBulkDeactivateReason(event.target.value)
                }
                placeholder={t("detail.bulkDeactivate.reasonPlaceholder")}
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDetailBulkDeactivateOpen(false)}
              >
                {t("detail.bulkDeactivate.cancel")}
              </Button>
              <Button
                type="button"
                className="bg-amber-600 text-white hover:bg-amber-700"
                disabled={
                  detailBulkDeactivating ||
                  !detailBulkDeactivateReason.trim()
                }
                onClick={() => void confirmDetailBulkDeactivate()}
              >
                {detailBulkDeactivating
                  ? t("detail.bulkDeactivate.deactivating")
                  : t("detail.bulkDeactivate.deactivate")}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
