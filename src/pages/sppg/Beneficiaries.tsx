import { api } from "@/api";
import {
  AlertBanner,
  FormField,
  LoadingState,
  PageHeading,
} from "@/components/sppg/common";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import FormModal from "@/components/sppg/form-modal";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "@/i18n";
import {
  ArrowLeftRightIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  TrashBinIcon,
} from "@/icons";
import type {
  Beneficiary,
  OptionsData,
  SppgProfileData,
} from "@/pages/sppg/types";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

const helper = createSppgColumnHelper<Beneficiary>();

const selectClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

const STATUS_LABEL: Record<string, string> = {
  aktif: "Aktif",
  non_aktif: "Non aktif",
  pindah: "Pindah",
  lulus: "Lulus",
};

// Pilihan jumlah baris per halaman tabel (default 10); dipakai juga untuk
// menghitung nomor global (halaman 2 mulai 11) dan jumlah halaman.
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100, 200];
const DEFAULT_PAGE_SIZE = 10;

type FormState = {
  institution_id: string;
  nama: string;
  nik: string;
  nisn: string;
  jenis_kelamin: string;
  kategori: string;
  kelas: string;
  jurusan: string;
  status: string;
  bulan: string;
  tahun: string;
  keterangan: string;
};

type InputMode = "individu" | "agregat";

type PrintFilter = {
  status: string;
  institution_id: string;
  kategori: string;
  jenis_kelamin: string;
};

// Filter tabel layar (pencarian + filter server-side).
type ListFilter = {
  q: string;
  kategori: string;
  jenis_kelamin: string;
  kelas: string;
  status: string;
};

const emptyListFilter: ListFilter = {
  q: "",
  kategori: "",
  jenis_kelamin: "",
  kelas: "",
  status: "",
};

const emptyForm: FormState = {
  institution_id: "",
  nama: "",
  nik: "",
  nisn: "",
  jenis_kelamin: "L",
  kategori: "",
  kelas: "",
  jurusan: "",
  status: "aktif",
  bulan: "",
  tahun: String(new Date().getFullYear()),
  keterangan: "",
};

const emptyPrintFilter: PrintFilter = {
  status: "aktif",
  institution_id: "",
  kategori: "",
  jenis_kelamin: "",
};

function toForm(row: Beneficiary): FormState {
  return {
    institution_id: String(row.institution_id ?? ""),
    nama: row.nama ?? "",
    nik: row.nik ?? "",
    nisn: row.nisn ?? "",
    jenis_kelamin: row.jenis_kelamin ?? "L",
    kategori: row.kategori ?? "",
    kelas: row.kelas === null ? "" : String(row.kelas),
    jurusan: row.jurusan ?? "",
    status: row.status ?? "aktif",
    bulan: row.bulan === null ? "" : String(row.bulan),
    tahun: row.tahun === null ? "" : String(row.tahun),
    keterangan: row.keterangan ?? "",
  };
}

function toPayload(form: FormState): Partial<Beneficiary> {
  return {
    institution_id: Number(form.institution_id),
    nama: form.nama.trim(),
    nik: form.nik.trim() || null,
    nisn: form.nisn.trim() || null,
    jenis_kelamin: form.jenis_kelamin,
    kategori: form.kategori,
    kelas: form.kelas === "" ? null : Number(form.kelas),
    jurusan: form.jurusan.trim() || null,
    status: form.status,
    bulan: form.bulan === "" ? null : Number(form.bulan),
    tahun: form.tahun === "" ? null : Number(form.tahun),
    keterangan: form.keterangan.trim() || null,
  };
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function Beneficiaries() {
  const t = useTranslations("beneficiaries");
  const [rows, setRows] = useState<Beneficiary[]>([]);
  const [options, setOptions] = useState<OptionsData | null>(null);
  const [profile, setProfile] = useState<SppgProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Pencarian + filter server-side di atas tabel.
  const [listFilter, setListFilter] = useState<ListFilter>(emptyListFilter);
  const [searchInput, setSearchInput] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const listRequestId = useRef(0);
  const listFilterReady = useRef(false);

  // Paginasi server-side: hanya halaman yang sedang tampil yang dimuat
  // (SATU request kecil per halaman); total berasal dari respons server.
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [total, setTotal] = useState(0);

  // Pilihan checkbox untuk hapus massal (disimpan per id agar tetap terpilih
  // saat pindah halaman; dikosongkan saat filter/pencarian berubah).
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(
    new Set(),
  );
  // Nama penerima yang terpilih, per id — dipakai dialog hapus massal untuk
  // menampilkan nama dari halaman lain (rows hanya berisi halaman tampil).
  const [selectedNames, setSelectedNames] = useState<Record<number, string>>(
    {},
  );
  // Baris lengkap penerima yang terpilih, per id — dipakai nonaktifkan
  // massal untuk membangun badan PUT (server menimpa kolom yang tidak
  // dikirim, jadi badan harus lengkap seperti toggle per baris).
  const [selectedRows, setSelectedRows] = useState<Record<number, Beneficiary>>(
    {},
  );
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteReason, setBulkDeleteReason] = useState("");
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkDeactivateOpen, setBulkDeactivateOpen] = useState(false);
  const [bulkDeactivateReason, setBulkDeactivateReason] = useState("");
  const [bulkDeactivating, setBulkDeactivating] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [mode, setMode] = useState<InputMode>("individu");
  const [jumlah, setJumlah] = useState("100");
  const [alasan, setAlasan] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Beneficiary | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [printOpen, setPrintOpen] = useState(false);
  const [printFilter, setPrintFilter] =
    useState<PrintFilter>(emptyPrintFilter);
  const [printing, setPrinting] = useState(false);

  const clearSelection = () => {
    setSelectedIds(new Set());
    setSelectedNames({});
    setSelectedRows({});
  };

  // Propagasi perubahan LIVE ke arsip: setelah tambah/ubah/nonaktifkan/
  // pindah ke Sampah, arsip hari ini dan sesudahnya ikut berubah (lembaga
  // yang berubah dihitung ulang dari data aktif); arsip sebelum hari ini
  // tidak disentuh. Kegagalan propagasi tidak membatalkan perubahan data
  // — hanya dilaporkan supaya bisa dicoba lagi.
  const propagateArchives = async (institutionIds: number[]) => {
    const unique = [
      ...new Set(institutionIds.filter((id) => Number.isFinite(id))),
    ];
    if (unique.length === 0) return;
    try {
      await api.refreshLiveArchives(unique);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui arsip.",
      );
    }
  };

  // Memuat SATU halaman hasil dari server (page 0-based di sini, 1-based di
  // API). Pilihan checkbox dipertahankan saat pindah halaman dan hanya
  // dikosongkan bila clearSelection diminta (filter/pencarian berubah).
  const loadList = async (
    filter: ListFilter,
    page = 0,
    clearSelectionFlag = false,
    size = pageSize,
  ) => {
    const requestId = ++listRequestId.current;
    setListLoading(true);
    try {
      const result = await api.beneficiariesPage({
        ...filter,
        page: page + 1,
        limit: size,
      });
      if (listRequestId.current !== requestId) return;
      // Bila halaman yang diminta sudah kosong (mis. setelah hapus massal),
      // mundur ke halaman terakhir yang masih berisi data.
      if (
        result.data.length === 0 &&
        page > 0 &&
        (result.total ?? 0) > 0
      ) {
        const lastPage = Math.max(
          0,
          Math.ceil((result.total ?? 0) / size) - 1,
        );
        if (lastPage !== page) {
          const retry = await api.beneficiariesPage({
            ...filter,
            page: lastPage + 1,
            limit: size,
          });
          if (listRequestId.current !== requestId) return;
          setRows(retry.data);
          setTotal(retry.total ?? 0);
          setPageIndex(lastPage);
          if (clearSelectionFlag) clearSelection();
          return;
        }
      }
      setRows(result.data);
      setTotal(result.total ?? 0);
      setPageIndex(page);
      if (clearSelectionFlag) clearSelection();
    } catch (err) {
      if (listRequestId.current !== requestId) return;
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      if (listRequestId.current === requestId) setListLoading(false);
    }
  };

  const handlePageChange = (nextPageIndex: number) => {
    void loadList(listFilter, nextPageIndex);
  };

  // Ganti jumlah baris per halaman lalu kembali ke halaman 1.
  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    void loadList(listFilter, 0, false, size);
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [optionData, profileData] = await Promise.all([
        api.options(),
        api.sppgProfile().catch(() => ({ data: null as SppgProfileData | null })),
      ]);
      setOptions(optionData);
      setProfile(profileData.data);
      await loadList(emptyListFilter, 0, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounce 300 ms: mengetik di kotak pencarian tidak langsung memuat ulang.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setListFilter((prev) =>
        prev.q === searchInput.trim()
          ? prev
          : { ...prev, q: searchInput.trim() },
      );
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  // Muat ulang daftar setiap filter/pencarian berubah (lewati pemanggilan
  // pertama — pemuatan awal sudah dilakukan load()): kembali ke halaman 1
  // dan kosongkan pilihan checkbox.
  useEffect(() => {
    if (!listFilterReady.current) {
      listFilterReady.current = true;
      return;
    }
    void loadList(listFilter, 0, true);
  }, [listFilter]);

  const updateListFilter = (patch: Partial<ListFilter>) => {
    setListFilter((prev) => ({ ...prev, ...patch }));
  };

  const resetListFilter = () => {
    setSearchInput("");
    setListFilter(emptyListFilter);
  };

  const isListFilterEmpty =
    !listFilter.q &&
    !listFilter.kategori &&
    !listFilter.jenis_kelamin &&
    !listFilter.kelas &&
    !listFilter.status &&
    !searchInput;

  const toggleSelection = (id: number, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    setSelectedNames((prev) => {
      const next = { ...prev };
      if (checked) {
        const row = rows.find((item) => item.id === id);
        if (row) next[id] = row.nama;
      } else {
        delete next[id];
      }
      return next;
    });
    setSelectedRows((prev) => {
      const next = { ...prev };
      if (checked) {
        const row = rows.find((item) => item.id === id);
        if (row) next[id] = row;
      } else {
        delete next[id];
      }
      return next;
    });
  };

  const togglePageSelection = (ids: number[], checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) ids.forEach((id) => next.add(id));
      else ids.forEach((id) => next.delete(id));
      return next;
    });
    setSelectedNames((prev) => {
      const next = { ...prev };
      if (checked) {
        for (const id of ids) {
          const row = rows.find((item) => item.id === id);
          if (row) next[id] = row.nama;
        }
      } else {
        for (const id of ids) delete next[id];
      }
      return next;
    });
    setSelectedRows((prev) => {
      const next = { ...prev };
      if (checked) {
        for (const id of ids) {
          const row = rows.find((item) => item.id === id);
          if (row) next[id] = row;
        }
      } else {
        for (const id of ids) delete next[id];
      }
      return next;
    });
  };

  const openBulkDelete = () => {
    setBulkDeleteReason("");
    setNotice(null);
    setError(null);
    setBulkDeleteOpen(true);
  };

  const confirmBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!bulkDeleteReason.trim()) {
      setError(t("bulkDelete.reasonRequired"));
      return;
    }
    setBulkDeleting(true);
    setError(null);
    const ids = Array.from(selectedIds).sort((a, b) => a - b);
    const institutionIds = ids.map((id) => selectedRows[id]?.institution_id ?? 0);
    let success = 0;
    let failed = 0;
    for (const id of ids) {
      try {
        await api.deleteBeneficiary(id, bulkDeleteReason.trim());
        success += 1;
      } catch {
        failed += 1;
      }
    }
    setBulkDeleting(false);
    setBulkDeleteOpen(false);
    setBulkDeleteReason("");
    clearSelection();
    if (success > 0) {
      setNotice(t("bulkDelete.deleted", { count: success }));
      await propagateArchives(institutionIds);
    }
    if (failed > 0)
      setError(t("bulkDelete.partialFailed", { failed, total: ids.length }));
    await loadList(listFilter, pageIndex);
  };

  // Penerima terpilih yang masih aktif — hanya mereka yang akan
  // dinonaktifkan; yang sudah non aktif dilewati.
  const deactivateTargets = Array.from(selectedIds)
    .map((id) => selectedRows[id])
    .filter((row): row is Beneficiary => Boolean(row) && row.status === "aktif")
    .sort((a, b) => a.id - b.id);

  const openBulkDeactivate = () => {
    if (deactivateTargets.length === 0) {
      setError(t("bulkDeactivate.noneActive"));
      return;
    }
    setBulkDeactivateReason("");
    setNotice(null);
    setError(null);
    setBulkDeactivateOpen(true);
  };

  // Nonaktifkan massal: status jadi non_aktif, data tetap tersimpan dan bisa
  // diaktifkan kembali. Badan PUT harus lengkap (server menimpa kolom yang
  // tidak dikirim), polanya sama seperti toggle per baris di detail lembaga.
  const confirmBulkDeactivate = async () => {
    if (deactivateTargets.length === 0) return;
    if (!bulkDeactivateReason.trim()) {
      setError(t("bulkDeactivate.reasonRequired"));
      return;
    }
    setBulkDeactivating(true);
    setError(null);
    const reason = bulkDeactivateReason.trim();
    let success = 0;
    let failed = 0;
    for (const row of deactivateTargets) {
      try {
        await api.updateBeneficiary(row.id, {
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
        success += 1;
      } catch {
        failed += 1;
      }
    }
    setBulkDeactivating(false);
    setBulkDeactivateOpen(false);
    setBulkDeactivateReason("");
    clearSelection();
    if (success > 0) {
      setNotice(t("bulkDeactivate.deactivated", { count: success }));
      await propagateArchives(
        deactivateTargets.map((row) => row.institution_id),
      );
    }
    if (failed > 0)
      setError(
        t("bulkDeactivate.partialFailed", {
          failed,
          total: deactivateTargets.length,
        }),
      );
    await loadList(listFilter, pageIndex);
  };

  const openCreate = () => {
    setEditingId(null);
    setMode("individu");
    setJumlah("100");
    setAlasan("");
    setForm({
      ...emptyForm,
      institution_id: options?.institutions[0]
        ? String(options.institutions[0].id)
        : "",
      kategori: options?.penerima[0]?.kode ?? "",
    });
    setNotice(null);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (row: Beneficiary) => {
    setEditingId(row.id);
    setMode("individu");
    setAlasan("");
    setForm(toForm(row));
    setNotice(null);
    setError(null);
    setFormOpen(true);
  };

  const openDelete = (row: Beneficiary) => {
    setDeleteTarget(row);
    setDeleteReason("");
    setNotice(null);
    setError(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (!deleteReason.trim()) {
      setError("Alasan wajib diisi.");
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await api.deleteBeneficiary(deleteTarget.id, deleteReason.trim());
      setNotice(`Penerima "${deleteTarget.nama}" dipindahkan ke Sampah.`);
      const institutionId = deleteTarget.institution_id;
      setDeleteTarget(null);
      setDeleteReason("");
      await propagateArchives([institutionId]);
      await loadList(listFilter, pageIndex);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus data.");
    } finally {
      setDeleting(false);
    }
  };

  const submit = async () => {
    if (!form.institution_id) {
      setError("Lembaga wajib dipilih.");
      return;
    }
    if (!form.kategori) {
      setError("Kategori wajib dipilih.");
      return;
    }
    if (!editingId && mode === "individu" && !form.nama.trim()) {
      setError("Nama wajib diisi.");
      return;
    }
    if (!editingId && mode === "agregat") {
      const total = Number(jumlah);
      if (!Number.isFinite(total) || total < 1) {
        setError("Jumlah penerima wajib diisi minimal 1.");
        return;
      }
    }
    if (editingId && !alasan.trim()) {
      setError("Alasan perubahan wajib diisi.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = toPayload(form);
      // Lembaga lama bila pindah lembaga saat ubah — kedua lembaganya
      // perlu propagasi arsip.
      const oldInstitutionId = editingId
        ? (rows.find((row) => row.id === editingId)?.institution_id ?? 0)
        : 0;
      if (editingId) {
        await api.updateBeneficiary(editingId, {
          ...payload,
          alasan: alasan.trim(),
        });
        setNotice("Data penerima diperbarui.");
      } else if (mode === "agregat") {
        const result = await api.createBeneficiary({
          ...payload,
          input_mode: "agregat",
          jumlah: Number(jumlah),
          alasan: alasan.trim() || undefined,
        });
        const created =
          result && typeof result === "object" && "created" in result
            ? result.created
            : Number(jumlah);
        setNotice(`${created} data penerima agregat ditambahkan.`);
      } else {
        await api.createBeneficiary({
          ...payload,
          alasan: alasan.trim() || undefined,
        });
        setNotice("Penerima baru ditambahkan.");
      }
      setFormOpen(false);
      // Setelah tambah baru, baris baru berada di halaman 1 (urut id terbaru);
      // setelah ubah, tetap di halaman yang sedang tampil.
      await propagateArchives([
        Number(form.institution_id),
        oldInstitutionId,
      ]);
      await loadList(listFilter, editingId ? pageIndex : 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data.");
    } finally {
      setSaving(false);
    }
  };

  const setField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const kategoriLabel = (kode: string) =>
    options?.penerima.find((item) => item.kode === kode)?.nama ?? kode;

  const buildFilterLabel = (filter: PrintFilter) => {
    const parts: string[] = [];
    if (filter.status && filter.status !== "semua") {
      parts.push(`Status: ${STATUS_LABEL[filter.status] ?? filter.status}`);
    }
    if (filter.kategori) {
      parts.push(`Kategori: ${kategoriLabel(filter.kategori)}`);
    }
    if (filter.institution_id) {
      const inst = options?.institutions.find(
        (item) => String(item.id) === filter.institution_id,
      );
      parts.push(`Lembaga: ${inst?.nama ?? `#${filter.institution_id}`}`);
    }
    if (filter.jenis_kelamin) {
      parts.push(
        `Jenis Kelamin: ${filter.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}`,
      );
    }
    return parts.join(" · ");
  };

  // Cetak PDF memuat SELURUH baris yang cocok dengan filter dialog cetak
  // (bukan hanya halaman yang sedang tampil). Pemuatan memakai batch
  // maksimal 4 request bersamaan agar tidak membebani server — aksi ini
  // dipicu pengguna dan jarang, jadi boleh memakan waktu beberapa detik.
  const cetakPdf = async () => {
    const filter = printFilter;
    setPrinting(true);
    let loaded: Beneficiary[];
    try {
      loaded = await api.beneficiariesList({
        status: filter.status === "semua" ? "" : filter.status,
        kategori: filter.kategori,
        jenis_kelamin: filter.jenis_kelamin,
        institution_id: filter.institution_id,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data untuk dicetak.",
      );
      setPrinting(false);
      return;
    }
    setPrinting(false);
    const filtered = loaded.filter((row) => {
      if (filter.status && filter.status !== "semua" && row.status !== filter.status)
        return false;
      if (filter.kategori && row.kategori !== filter.kategori) return false;
      if (
        filter.institution_id &&
        String(row.institution_id) !== filter.institution_id
      )
        return false;
      if (filter.jenis_kelamin && row.jenis_kelamin !== filter.jenis_kelamin)
        return false;
      return true;
    });

    const groups = new Map<string, Beneficiary[]>();
    for (const row of filtered) {
      const key = row.institution_nama || "Tanpa Lembaga";
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }

    const jmlLaki = filtered.filter((row) => row.jenis_kelamin === "L").length;
    const jmlPerempuan = filtered.filter(
      (row) => row.jenis_kelamin === "P",
    ).length;
    const dicetak = new Date().toLocaleString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const filterLabel = buildFilterLabel(filter);
    const profileName = profile?.nama ?? "SPPG Samarang";
    const alamat = [
      profile?.alamat,
      profile?.kecamatan ? `Kec. ${profile.kecamatan}` : null,
      profile?.kabupaten,
      profile?.provinsi,
    ]
      .filter(Boolean)
      .join(", ");
    const telepon = profile?.telepon ? ` | Telp. ${profile.telepon}` : "";

    const groupHtml = Array.from(groups.entries())
      .map(([groupLabel, items]) => {
        const laki = items.filter((row) => row.jenis_kelamin === "L").length;
        const perempuan = items.filter(
          (row) => row.jenis_kelamin === "P",
        ).length;
        const body = items
          .map(
            (row, index) => `<tr>
              <td>${index + 1}</td>
              <td class="left name">${esc(row.nama)}</td>
              <td>${esc(row.nik ?? "-")}</td>
              <td>${esc(row.nisn ?? "-")}</td>
              <td><span class="badge ${row.jenis_kelamin === "L" ? "badge-l" : "badge-p"}">${esc(row.jenis_kelamin)}</span></td>
              <td><span class="badge badge-kategori">${esc(kategoriLabel(row.kategori))}</span></td>
              <td>${esc(row.kelas ?? "-")}</td>
              <td><span class="badge badge-${esc(row.status)}">${esc(STATUS_LABEL[row.status] ?? row.status)}</span></td>
              <td class="left">${esc(row.keterangan ?? "-")}</td>
            </tr>`,
          )
          .join("");
        return `<h2>${esc(groupLabel)} (${items.length} orang)</h2>
          <table class="data">
            <thead><tr>
              <th style="width:7mm">No</th>
              <th class="left" style="width:65mm">Nama</th>
              <th style="width:30mm">NIK</th>
              <th style="width:20mm">NISN</th>
              <th style="width:12mm">L/P</th>
              <th style="width:25mm">Kategori</th>
              <th style="width:15mm">Kelas</th>
              <th style="width:20mm">Status</th>
              <th class="left" style="width:45mm">Keterangan</th>
            </tr></thead>
            <tbody>${body}</tbody>
            <tfoot><tr>
              <td colspan="4" class="left">Subtotal ${esc(groupLabel)}</td>
              <td colspan="2">L: ${laki} / P: ${perempuan}</td>
              <td colspan="3"><strong>${items.length} orang</strong></td>
            </tr></tfoot>
          </table>`;
      })
      .join("");

    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
<title>Daftar Penerima Manfaat - ${esc(profileName)}</title>
<style>
@page { size: A4 landscape; margin: 11mm 11mm 13mm 11mm; }
* { box-sizing: border-box; }
body { font-family: "DejaVu Sans", Arial, sans-serif; font-size: 8.4pt; line-height: 1.4; color: #1f2937; margin: 0; }
.head { border-bottom: 2pt solid #059669; padding-bottom: 5pt; margin-bottom: 8pt; }
.org { font-size: 13pt; font-weight: bold; color: #065f46; }
.addr { font-size: 7.6pt; color: #6b7280; margin-top: 1pt; }
.doc-title { font-size: 11.5pt; font-weight: bold; color: #111827; margin: 0 0 2pt; }
.doc-meta { font-size: 8pt; color: #4b5563; margin-bottom: 9pt; }
.doc-meta strong { color: #065f46; }
.badge { display: inline-block; padding: 1pt 5pt; border-radius: 8pt; font-size: 6.8pt; font-weight: bold; }
.badge-l { background: #eff6ff; color: #1d4ed8; }
.badge-p { background: #fdf2f8; color: #be185d; }
.badge-aktif { background: #ecfdf5; color: #047857; }
.badge-non_aktif { background: #fef2f2; color: #991b1b; }
.badge-pindah { background: #fffbeb; color: #b45309; }
.badge-kategori { background: #f0f9ff; color: #0369a1; }
h2 { font-size: 9.3pt; color: #065f46; margin: 8pt 0 4pt; }
table.data { width: 100%; border-collapse: collapse; margin-bottom: 8pt; }
table.data thead { display: table-header-group; }
table.data th { background: #ecfdf5; color: #065f46; border: 0.6pt solid #a7f3d0; padding: 3.2pt 3pt; text-align: center; font-size: 7.2pt; font-weight: bold; }
table.data th.left { text-align: left; }
table.data td { border: 0.6pt solid #e5e7eb; padding: 3pt; text-align: center; font-size: 7.6pt; vertical-align: middle; }
table.data td.left { text-align: left; }
table.data tbody tr:nth-child(even) td { background: #f9fafb; }
table.data tr { page-break-inside: avoid; }
table.data tfoot td { background: #ecfdf5; border-top: 1.2pt solid #059669; color: #065f46; font-weight: bold; }
.name { font-weight: bold; color: #111827; }
.summary-box { width: 100%; border-collapse: collapse; margin-bottom: 8pt; }
.summary-box td { border: 0.6pt solid #e5e7eb; padding: 4pt 6pt; font-size: 8pt; }
.summary-box .label { color: #4b5563; }
.summary-box .value { font-weight: bold; color: #111827; text-align: right; }
.summary-box .total td { background: #065f46; color: #fff; border-color: #065f46; font-weight: bold; }
.summary-box .total .label, .summary-box .total .value { color: #fff; }
.legend { margin-top: 3pt; font-size: 6.9pt; color: #6b7280; }
.footer { margin-top: 10pt; border-top: 0.6pt solid #d1d5db; padding-top: 4pt; font-size: 6.9pt; color: #9ca3af; }
.footer .right { float: right; }
</style></head><body>
<div class="head">
  <div class="org">${esc(profileName)}</div>
  <div class="addr">${esc(alamat || "-")}${esc(telepon)}</div>
</div>
<div class="doc-title">Daftar Penerima Manfaat</div>
<div class="doc-meta">
  Dicetak pada <strong>${esc(dicetak)}</strong>
  &nbsp;|&nbsp; Total: <strong>${filtered.length} orang</strong>
  &nbsp;|&nbsp; L: <strong>${jmlLaki}</strong> / P: <strong>${jmlPerempuan}</strong>
  ${filterLabel ? `&nbsp;|&nbsp; Filter: <strong>${esc(filterLabel)}</strong>` : ""}
</div>
${groupHtml || '<p style="text-align:center;color:#6b7280;padding:16pt 0">Tidak ada data yang cocok dengan filter.</p>'}
<h2>Rekap Jenis Kelamin</h2>
<table class="summary-box">
  <tr>
    <td style="width:50%"><span class="label">Laki-laki</span><span class="value" style="float:right">${jmlLaki}</span></td>
    <td style="width:50%"><span class="label">Perempuan</span><span class="value" style="float:right">${jmlPerempuan}</span></td>
  </tr>
  <tr class="total"><td colspan="2"><span class="label">TOTAL PENERIMA MANFAAT</span><span class="value" style="float:right">${filtered.length} orang</span></td></tr>
</table>
<div class="legend">Keterangan: L = Laki-laki, P = Perempuan. Data dikelompokkan berdasarkan lembaga.</div>
<div class="footer">Dicetak ${esc(dicetak)} oleh Sistem.<span class="right">${esc(profileName)}</span></div>
</body></html>`;

    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
    setPrintOpen(false);
  };

  const columns = helper.columns([
    helper.display({
      id: "no",
      header: () => t("table.no"),
      cell: (info) => (
        <span className="tabular-nums">
          {pageIndex * pageSize + info.row.getDisplayIndex() + 1}
        </span>
      ),
    }),
    helper.display({
      id: "select",
      header: (info) => {
        const pageRows = info.table.getRowModel().rows;
        const pageIds = pageRows.map((row) => row.original.id);
        const selectedOnPage = pageIds.filter((id) =>
          selectedIds.has(id),
        ).length;
        const allSelected =
          pageRows.length > 0 && selectedOnPage === pageRows.length;
        const someSelected = selectedOnPage > 0 && !allSelected;
        return (
          <Checkbox
            aria-label={t("table.selectAll")}
            checked={allSelected}
            indeterminate={someSelected}
            onCheckedChange={(checked) =>
              togglePageSelection(pageIds, checked === true)
            }
          />
        );
      },
      cell: (info) => (
        <Checkbox
          aria-label={t("table.selectRow", { nama: info.row.original.nama })}
          checked={selectedIds.has(info.row.original.id)}
          onCheckedChange={(checked) =>
            toggleSelection(info.row.original.id, checked === true)
          }
        />
      ),
    }),
    helper.accessor("nama", {
      id: "nama",
      header: "Nama",
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("institution_nama", {
      id: "institution_nama",
      header: "Lembaga",
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("kategori", {
      id: "kategori",
      header: "Kategori",
    }),
    helper.accessor("jenis_kelamin", {
      id: "jenis_kelamin",
      header: "JK",
    }),
    helper.accessor("kelas", {
      id: "kelas",
      header: "Kelas",
      cell: (info) => info.getValue() ?? "-",
    }),
    helper.accessor("status", {
      id: "status",
      header: "Status",
      cell: (info) => {
        const value = String(info.getValue());
        return (
          <Badge
            size="sm"
            variant="light"
            color={value === "aktif" ? "success" : "warning"}
          >
            {STATUS_LABEL[value] ?? value}
          </Badge>
        );
      },
    }),
    helper.display({
      id: "actions",
      header: "Aksi",
      cell: (info) => (
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Ubah"
            onClick={() => openEdit(info.row.original)}
          >
            <PencilIcon className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Pindahkan ke Sampah"
            onClick={() => openDelete(info.row.original)}
          >
            <TrashBinIcon className="size-4 text-red-500" />
          </Button>
        </div>
      ),
    }),
  ]);

  return (
    <div>
      <PageMeta
        title="Penerima Manfaat — SPPG Samarang"
        description="Kelola data penerima manfaat"
      />
      <PageHeading
        title="Penerima Manfaat"
        description={`${total} data penerima · gunakan pencarian, sorting, dan pagination pada tabel.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setPrintOpen(true)}
              disabled={!options}
            >
              <DownloadIcon className="size-4" />
              Cetak PDF
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link to="/admin/impor-ekspor" />}
            >
              <ArrowLeftRightIcon className="size-4" />
              Impor / Ekspor
            </Button>
            <Button
              onClick={openCreate}
              disabled={!options}
              className="shrink-0"
            >
              <PlusIcon className="size-4" />
              Tambah Penerima
            </Button>
          </div>
        }
      />

      <AlertBanner message={error} />
      <AlertBanner message={notice} variant="success" />
      {loading && !rows.length && <LoadingState />}

      {!loading && (
        <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="beneficiaries-search"
                className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {t("filters.search")}
              </label>
              <InputGroup className="h-11">
                <InputGroupAddon align="inline-start">
                  <SearchIcon className="size-4 text-gray-400" />
                </InputGroupAddon>
                <InputGroupInput
                  id="beneficiaries-search"
                  type="search"
                  value={searchInput}
                  placeholder={t("filters.searchPlaceholder")}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </InputGroup>
            </div>
            <div>
              <label
                htmlFor="beneficiaries-filter-kategori"
                className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {t("filters.kategori")}
              </label>
              <select
                id="beneficiaries-filter-kategori"
                className={selectClass}
                value={listFilter.kategori}
                onChange={(event) =>
                  updateListFilter({ kategori: event.target.value })
                }
              >
                <option value="">{t("filters.allKategori")}</option>
                {options?.penerima.map((cat) => (
                  <option key={cat.kode} value={cat.kode}>
                    {cat.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="beneficiaries-filter-jenis-kelamin"
                className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {t("filters.jenisKelamin")}
              </label>
              <select
                id="beneficiaries-filter-jenis-kelamin"
                className={selectClass}
                value={listFilter.jenis_kelamin}
                onChange={(event) =>
                  updateListFilter({ jenis_kelamin: event.target.value })
                }
              >
                <option value="">{t("filters.allJenisKelamin")}</option>
                <option value="L">{t("filters.male")}</option>
                <option value="P">{t("filters.female")}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="beneficiaries-filter-kelas"
                className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {t("filters.kelas")}
              </label>
              <select
                id="beneficiaries-filter-kelas"
                className={selectClass}
                value={listFilter.kelas}
                onChange={(event) =>
                  updateListFilter({ kelas: event.target.value })
                }
              >
                <option value="">{t("filters.allKelas")}</option>
                {Array.from({ length: 12 }, (_, index) => index + 1).map(
                  (kelas) => (
                    <option key={kelas} value={kelas}>
                      {kelas}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label
                htmlFor="beneficiaries-filter-status"
                className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                {t("filters.status")}
              </label>
              <select
                id="beneficiaries-filter-status"
                className={selectClass}
                value={listFilter.status}
                onChange={(event) =>
                  updateListFilter({ status: event.target.value })
                }
              >
                <option value="">{t("filters.allStatus")}</option>
                <option value="aktif">{t("status.aktif")}</option>
                <option value="non_aktif">{t("status.non_aktif")}</option>
                <option value="pindah">{t("status.pindah")}</option>
                <option value="lulus">{t("status.lulus")}</option>
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetListFilter}
              disabled={isListFilterEmpty}
            >
              {t("filters.reset")}
            </Button>
            {listLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                <Spinner className="size-3.5" />
                {t("filters.loading")}
              </span>
            )}
            {selectedIds.size > 0 && (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="bg-amber-600 text-white hover:bg-amber-700"
                  onClick={openBulkDeactivate}
                >
                  {t("bulkDeactivate.button", { count: selectedIds.size })}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={openBulkDelete}
                >
                  {t("bulkDelete.button", { count: selectedIds.size })}
                </Button>
              </>
            )}
            <label
              htmlFor="beneficiaries-page-size"
              className="ms-auto flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"
            >
              {t("table.pageSize")}
              <select
                id="beneficiaries-page-size"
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
              {t("filters.total", { total })}
            </span>
          </div>
        </div>
      )}

      {!loading && (
        <DataTable
          key={[
            listFilter.q,
            listFilter.kategori,
            listFilter.jenis_kelamin,
            listFilter.kelas,
            listFilter.status,
          ].join("|")}
          data={rows}
          columns={columns}
          title="Daftar Penerima"
          description="Klik header kolom untuk mengurutkan data."
          hideSearch
          pageSize={pageSize}
          serverPagination={{
            pageIndex,
            pageCount: Math.max(1, Math.ceil(total / pageSize)),
            total,
            onPageChange: handlePageChange,
          }}
        />
      )}

      <FormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Ubah Penerima" : "Tambah Penerima"}
        description={
          editingId
            ? "Perubahan data wajib disertai alasan agar tercatat pada riwayat."
            : "Lengkapi data sesuai identitas penerima."
        }
        className="max-w-3xl"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </>
        }
      >
        {!editingId && (
          <FormField label="Mode Input" className="mb-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-gray-200 p-3 text-sm dark:border-gray-700">
                <input
                  type="radio"
                  name="input_mode"
                  className="mt-0.5 size-4"
                  checked={mode === "individu"}
                  onChange={() => setMode("individu")}
                />
                <span>
                  <span className="block font-medium text-gray-800 dark:text-white/90">
                    Individu
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Data lengkap per penerima (nama, NIK, NISN, jenis kelamin).
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-gray-200 p-3 text-sm dark:border-gray-700">
                <input
                  type="radio"
                  name="input_mode"
                  className="mt-0.5 size-4"
                  checked={mode === "agregat"}
                  onChange={() => setMode("agregat")}
                />
                <span>
                  <span className="block font-medium text-gray-800 dark:text-white/90">
                    Jumlah / Agregat
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Input angka saja per kelas, penerima dibuat otomatis.
                  </span>
                </span>
              </label>
            </div>
          </FormField>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {!editingId && mode === "agregat" && (
            <FormField label="Jumlah Penerima" className="sm:col-span-2">
              <Input
                type="number"
                min={1}
                max={10000}
                required
                value={jumlah}
                onChange={(event) => setJumlah(event.target.value)}
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Sistem membuat data penerima sebanyak jumlah ini dengan nama
                otomatis per lembaga dan kelas.
              </p>
            </FormField>
          )}

          {mode === "individu" || editingId ? (
            <FormField label="Nama" className="sm:col-span-2">
              <Input
                required
                value={form.nama}
                onChange={(event) => setField("nama", event.target.value)}
              />
            </FormField>
          ) : null}

          <FormField label="Lembaga">
            <select
              required
              className={selectClass}
              value={form.institution_id}
              onChange={(event) => setField("institution_id", event.target.value)}
            >
              <option value="">Pilih lembaga</option>
              {options?.institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.nama}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Kategori">
            <select
              required
              className={selectClass}
              value={form.kategori}
              onChange={(event) => setField("kategori", event.target.value)}
            >
              <option value="">Pilih kategori</option>
              {options?.penerima.map((cat) => (
                <option key={cat.kode} value={cat.kode}>
                  {cat.nama}
                </option>
              ))}
            </select>
          </FormField>

          {(mode === "individu" || editingId) && (
            <FormField label="Jenis Kelamin">
              <select
                className={selectClass}
                value={form.jenis_kelamin}
                onChange={(event) =>
                  setField("jenis_kelamin", event.target.value)
                }
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </FormField>
          )}

          <FormField label="Status">
            <select
              className={selectClass}
              value={form.status}
              onChange={(event) => setField("status", event.target.value)}
            >
              <option value="aktif">Aktif</option>
              <option value="non_aktif">Non aktif</option>
              <option value="pindah">Pindah</option>
            </select>
          </FormField>

          {(mode === "individu" || editingId) && (
            <>
              <FormField label="NIK">
                <Input
                  value={form.nik}
                  onChange={(event) => setField("nik", event.target.value)}
                />
              </FormField>
              <FormField label="NISN">
                <Input
                  value={form.nisn}
                  onChange={(event) => setField("nisn", event.target.value)}
                />
              </FormField>
            </>
          )}

          <FormField label="Kelas">
            <Input
              type="number"
              min={1}
              max={12}
              value={form.kelas}
              onChange={(event) => setField("kelas", event.target.value)}
            />
          </FormField>

          {(mode === "individu" || editingId) && (
            <FormField label="Jurusan">
              <Input
                value={form.jurusan}
                onChange={(event) => setField("jurusan", event.target.value)}
              />
            </FormField>
          )}

          <FormField label="Bulan">
            <select
              className={selectClass}
              value={form.bulan}
              onChange={(event) => setField("bulan", event.target.value)}
            >
              <option value="">-</option>
              {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
                <option key={month} value={month}>
                  {month}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Tahun">
            <Input
              type="number"
              value={form.tahun}
              onChange={(event) => setField("tahun", event.target.value)}
            />
          </FormField>
          <FormField label="Keterangan" className="sm:col-span-2">
            <Textarea
              value={form.keterangan}
              onChange={(event) => setField("keterangan", event.target.value)}
              placeholder={
                mode === "agregat" && !editingId
                  ? "mis. Rekapitulasi jumlah per kelas"
                  : undefined
              }
            />
          </FormField>

          <FormField
            label={
              editingId
                ? "Alasan Perubahan (wajib)"
                : "Alasan (opsional)"
            }
            className="sm:col-span-2"
          >
            <Textarea
              required={Boolean(editingId)}
              value={alasan}
              onChange={(event) => setAlasan(event.target.value)}
              placeholder={
                editingId
                  ? "Jelaskan alasan perubahan data penerima..."
                  : "Catatan alasan penambahan (opsional)..."
              }
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Pindahkan ke Sampah"
        description="Alasan wajib diisi dan akan disimpan pada Riwayat Perubahan. Data tidak dihapus permanen dan bisa dikembalikan dari halaman Sampah."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => void confirmDelete()}
              disabled={deleting || !deleteReason.trim()}
            >
              {deleting ? "Memindahkan..." : "Pindahkan ke Sampah"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-700 dark:bg-white/3">
            <p className="text-xs font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
              Data yang akan dipindahkan ke Sampah
            </p>
            <p className="mt-1 font-semibold text-gray-800 dark:text-white/90">
              {deleteTarget?.nama}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {deleteTarget?.institution_nama ?? "-"} ·{" "}
              {deleteTarget ? kategoriLabel(deleteTarget.kategori) : "-"}
            </p>
          </div>
          <FormField label="Alasan (wajib)">
            <Textarea
              required
              value={deleteReason}
              onChange={(event) => setDeleteReason(event.target.value)}
              placeholder="Jelaskan alasan memindahkan data ke Sampah..."
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title={t("bulkDelete.title")}
        description={t("bulkDelete.description", { count: selectedIds.size })}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkDeleteOpen(false)}
            >
              {t("bulkDelete.cancel")}
            </Button>
            <Button
              type="button"
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => void confirmBulkDelete()}
              disabled={bulkDeleting || !bulkDeleteReason.trim()}
            >
              {bulkDeleting ? t("bulkDelete.deleting") : t("bulkDelete.delete")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-700 dark:bg-white/3">
            <p className="text-xs font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
              {t("bulkDelete.selectedTitle")}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 ps-5 font-medium text-gray-800 dark:text-white/90">
              {Object.entries(selectedNames)
                .slice(0, 5)
                .map(([id, nama]) => (
                  <li key={id}>{nama}</li>
                ))}
            </ul>
            {selectedIds.size > 5 && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {t("bulkDelete.andMore", { count: selectedIds.size - 5 })}
              </p>
            )}
          </div>
          <FormField label={t("bulkDelete.reason")}>
            <Textarea
              required
              value={bulkDeleteReason}
              onChange={(event) => setBulkDeleteReason(event.target.value)}
              placeholder={t("bulkDelete.reasonPlaceholder")}
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={bulkDeactivateOpen}
        onClose={() => setBulkDeactivateOpen(false)}
        title={t("bulkDeactivate.title")}
        description={t("bulkDeactivate.description", {
          count: deactivateTargets.length,
        })}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkDeactivateOpen(false)}
            >
              {t("bulkDeactivate.cancel")}
            </Button>
            <Button
              type="button"
              className="bg-amber-600 text-white hover:bg-amber-700"
              onClick={() => void confirmBulkDeactivate()}
              disabled={bulkDeactivating || !bulkDeactivateReason.trim()}
            >
              {bulkDeactivating
                ? t("bulkDeactivate.deactivating")
                : t("bulkDeactivate.deactivate")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-gray-700 dark:bg-white/3">
            <p className="text-xs font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
              {t("bulkDeactivate.selectedTitle")}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 ps-5 font-medium text-gray-800 dark:text-white/90">
              {deactivateTargets.slice(0, 5).map((row) => (
                <li key={row.id}>{row.nama}</li>
              ))}
            </ul>
            {deactivateTargets.length > 5 && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {t("bulkDeactivate.andMore", {
                  count: deactivateTargets.length - 5,
                })}
              </p>
            )}
          </div>
          <FormField label={t("bulkDeactivate.reason")}>
            <Textarea
              required
              value={bulkDeactivateReason}
              onChange={(event) => setBulkDeactivateReason(event.target.value)}
              placeholder={t("bulkDeactivate.reasonPlaceholder")}
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Cetak Daftar Penerima Manfaat"
        description="Pilih filter data yang akan dicetak. Kosongkan untuk mencetak semua data."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPrintOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => void cetakPdf()}
              disabled={printing}
            >
              <DownloadIcon className="size-4" />
              Cetak PDF
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Status">
            <select
              className={selectClass}
              value={printFilter.status}
              onChange={(event) =>
                setPrintFilter((prev) => ({
                  ...prev,
                  status: event.target.value,
                }))
              }
            >
              <option value="semua">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="non_aktif">Non aktif</option>
              <option value="pindah">Pindah</option>
            </select>
          </FormField>
          <FormField label="Jenis Kelamin">
            <select
              className={selectClass}
              value={printFilter.jenis_kelamin}
              onChange={(event) =>
                setPrintFilter((prev) => ({
                  ...prev,
                  jenis_kelamin: event.target.value,
                }))
              }
            >
              <option value="">Semua</option>
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </FormField>
          <FormField label="Lembaga">
            <select
              className={selectClass}
              value={printFilter.institution_id}
              onChange={(event) =>
                setPrintFilter((prev) => ({
                  ...prev,
                  institution_id: event.target.value,
                }))
              }
            >
              <option value="">Semua Lembaga</option>
              {options?.institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.nama}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Kategori">
            <select
              className={selectClass}
              value={printFilter.kategori}
              onChange={(event) =>
                setPrintFilter((prev) => ({
                  ...prev,
                  kategori: event.target.value,
                }))
              }
            >
              <option value="">Semua Kategori</option>
              {options?.penerima.map((cat) => (
                <option key={cat.kode} value={cat.kode}>
                  {cat.nama}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
          Data dikelompokkan per lembaga, lengkap dengan subtotal per lembaga
          dan rekap jenis kelamin.
        </p>
      </FormModal>
    </div>
  );
}
