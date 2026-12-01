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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PencilIcon, PlusIcon, TrashBinIcon } from "@/icons";
import type { Category } from "@/pages/sppg/types";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<Category>();
const selectClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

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

type FormState = {
  kode: string;
  nama: string;
  jenis: string;
  grup: string;
  urutan: string;
  is_active: boolean;
  keterangan: string;
  has_class: boolean;
};

const emptyForm: FormState = {
  kode: "",
  nama: "",
  jenis: "penerima",
  grup: "",
  urutan: "0",
  is_active: true,
  keterangan: "",
  has_class: false,
};

function toForm(row: Category): FormState {
  return {
    kode: row.kode ?? "",
    nama: row.nama ?? "",
    jenis: row.jenis ?? "penerima",
    grup: row.grup ?? "",
    urutan: String(row.urutan ?? 0),
    is_active: Boolean(row.is_active),
    keterangan: row.keterangan ?? "",
    has_class: Boolean(row.has_class),
  };
}

function toPayload(form: FormState): Partial<Category> {
  return {
    kode: form.kode.trim().toLowerCase(),
    nama: form.nama.trim(),
    jenis: form.jenis,
    grup: form.grup.trim() || null,
    urutan: Number(form.urutan) || 0,
    is_active: form.is_active,
    keterangan: form.keterangan.trim() || null,
    has_class: form.has_class,
  };
}

export default function Categories() {
  const [rows, setRows] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.categories();
      setRows(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setNotice(null);
    setFormOpen(true);
  };

  const openEdit = (row: Category) => {
    setEditingId(row.id);
    setForm(toForm(row));
    setNotice(null);
    setFormOpen(true);
  };

  const remove = async (row: Category) => {
    if (!window.confirm(`Hapus kategori "${row.nama}"?`)) return;
    setError(null);
    try {
      await api.deleteCategory(row.id);
      setNotice(`Kategori "${row.nama}" dihapus.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus data.");
    }
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = toPayload(form);
      if (editingId) {
        await api.updateCategory(editingId, payload);
        setNotice("Kategori diperbarui.");
      } else {
        await api.createCategory(payload);
        setNotice("Kategori baru ditambahkan.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data.");
    } finally {
      setSaving(false);
    }
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const columns = helper.columns([
    helper.accessor("kode", {
      id: "kode",
      header: "Kode",
      cell: (info) => (
        <span className="font-mono text-xs font-medium text-brand-600 dark:text-brand-400">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("nama", {
      id: "nama",
      header: "Nama Kategori",
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("jenis", {
      id: "jenis",
      header: "Jenis",
      cell: (info) => <Badge size="sm" variant="light">{info.getValue()}</Badge>,
    }),
    helper.accessor("grup", {
      id: "grup",
      header: "Grup Rekap",
      cell: (info) =>
        (info.getValue() && GRUP_LABELS[info.getValue() as string]) || "-",
    }),
    helper.accessor("usage_count", {
      id: "usage_count",
      header: "Penerima",
      cell: (info) => info.getValue() ?? 0,
    }),
    helper.accessor("is_active", {
      id: "is_active",
      header: "Status",
      cell: (info) => (
        <Badge
          size="sm"
          variant="light"
          color={info.getValue() ? "success" : "warning"}
        >
          {info.getValue() ? "Aktif" : "Non aktif"}
        </Badge>
      ),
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
            aria-label="Hapus"
            onClick={() => void remove(info.row.original)}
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
        title="Kategori — SPPG Samarang"
        description="Kelola kategori penerima dan lembaga"
      />
      <PageHeading
        title="Kategori"
        description={`${rows.length} kategori terdaftar.`}
        action={
          <Button onClick={openCreate}>
            <PlusIcon className="size-4" />
            Tambah Kategori
          </Button>
        }
      />

      <AlertBanner message={error} />
      <AlertBanner message={notice} variant="success" />
      {loading && !rows.length && <LoadingState />}

      {!loading && (
        <DataTable
          data={rows}
          columns={columns}
          title="Daftar Kategori"
          searchPlaceholder="Cari kode atau nama kategori..."
          pageSize={10}
        />
      )}

      <FormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Ubah Kategori" : "Tambah Kategori"}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Kode">
            <Input
              required
              value={form.kode}
              onChange={(event) => setField("kode", event.target.value)}
              placeholder="contoh: balita"
            />
          </FormField>
          <FormField label="Nama Kategori">
            <Input
              required
              value={form.nama}
              onChange={(event) => setField("nama", event.target.value)}
            />
          </FormField>
          <FormField label="Jenis">
            <select
              className={selectClass}
              value={form.jenis}
              onChange={(event) => setField("jenis", event.target.value)}
            >
              <option value="penerima">Penerima</option>
              <option value="lembaga">Lembaga</option>
              <option value="jenjang">Jenjang</option>
            </select>
          </FormField>
          <FormField label="Grup Rekap">
            <select
              className={selectClass}
              value={form.grup}
              onChange={(event) => setField("grup", event.target.value)}
            >
              <option value="">Tanpa grup</option>
              {Object.entries(GRUP_LABELS).map(([kode, label]) => (
                <option key={kode} value={kode}>
                  {label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Urutan">
            <Input
              type="number"
              value={form.urutan}
              onChange={(event) => setField("urutan", event.target.value)}
            />
          </FormField>
          <FormField label="Keterangan" className="sm:col-span-2">
            <Textarea
              value={form.keterangan}
              onChange={(event) => setField("keterangan", event.target.value)}
            />
          </FormField>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 rounded border-gray-300 text-brand-500"
              checked={form.is_active}
              onChange={(event) => setField("is_active", event.target.checked)}
            />
            <span className="text-sm text-gray-700 dark:text-gray-300">Aktif</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 rounded border-gray-300 text-brand-500"
              checked={form.has_class}
              onChange={(event) => setField("has_class", event.target.checked)}
            />
            <span className="text-sm text-gray-700 dark:text-gray-300">
              Menggunakan kelas
            </span>
          </label>
        </div>
      </FormModal>
    </div>
  );
}
