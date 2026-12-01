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
import type { Category, Institution, OptionsData } from "@/pages/sppg/types";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<Institution>();
const selectClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

type FormState = {
  nama: string;
  tipe: string;
  jenjang: string;
  category_id: string;
  alamat: string;
  penanggung_jawab: string;
  telepon: string;
  urutan: string;
  is_active: boolean;
  latitude: string;
  longitude: string;
};

const emptyForm: FormState = {
  nama: "",
  tipe: "sekolah",
  jenjang: "",
  category_id: "",
  alamat: "",
  penanggung_jawab: "",
  telepon: "",
  urutan: "0",
  is_active: true,
  latitude: "",
  longitude: "",
};

function toForm(row: Institution): FormState {
  return {
    nama: row.nama ?? "",
    tipe: row.tipe ?? "sekolah",
    jenjang: row.jenjang ?? "",
    category_id: row.category_id === null ? "" : String(row.category_id),
    alamat: row.alamat ?? "",
    penanggung_jawab: row.penanggung_jawab ?? "",
    telepon: row.telepon ?? "",
    urutan: String(row.urutan ?? 0),
    is_active: Boolean(row.is_active),
    latitude: row.latitude === null ? "" : String(row.latitude),
    longitude: row.longitude === null ? "" : String(row.longitude),
  };
}

function toPayload(form: FormState): Partial<Institution> {
  return {
    nama: form.nama.trim(),
    tipe: form.tipe,
    jenjang: form.jenjang.trim() || null,
    category_id: form.category_id === "" ? null : Number(form.category_id),
    alamat: form.alamat.trim() || null,
    penanggung_jawab: form.penanggung_jawab.trim() || null,
    telepon: form.telepon.trim() || null,
    urutan: Number(form.urutan) || 0,
    is_active: form.is_active,
    latitude: form.latitude === "" ? null : Number(form.latitude),
    longitude: form.longitude === "" ? null : Number(form.longitude),
  };
}

export default function Institutions() {
  const [rows, setRows] = useState<Institution[]>([]);
  const [options, setOptions] = useState<OptionsData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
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
      const [institutions, optionData, categoryData] = await Promise.all([
        api.institutions(),
        api.options(),
        api.categories(),
      ]);
      setRows(institutions.data);
      setOptions(optionData);
      setCategories(categoryData.data.filter((item) => item.jenis === "lembaga"));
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

  const openEdit = (row: Institution) => {
    setEditingId(row.id);
    setForm(toForm(row));
    setNotice(null);
    setFormOpen(true);
  };

  const remove = async (row: Institution) => {
    if (!window.confirm(`Hapus lembaga "${row.nama}"?`)) return;
    setError(null);
    try {
      await api.deleteInstitution(row.id);
      setNotice(`Lembaga "${row.nama}" dihapus.`);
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
        await api.updateInstitution(editingId, payload);
        setNotice("Data lembaga diperbarui.");
      } else {
        await api.createInstitution(payload);
        setNotice("Lembaga baru ditambahkan.");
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
    helper.accessor("nama", {
      id: "nama",
      header: "Nama Lembaga",
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("tipe", {
      id: "tipe",
      header: "Tipe",
      cell: (info) => (
        <Badge size="sm" variant="light" color="primary">
          {info.getValue()}
        </Badge>
      ),
    }),
    helper.accessor("jenjang", {
      id: "jenjang",
      header: "Jenjang",
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("category_nama", {
      id: "category_nama",
      header: "Kategori",
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("jumlah_penerima", {
      id: "jumlah_penerima",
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
        title="Lembaga — SPPG Samarang"
        description="Kelola sekolah dan posyandu penerima manfaat"
      />
      <PageHeading
        title="Lembaga"
        description={`${rows.length} lembaga terdaftar.`}
        action={
          <Button onClick={openCreate}>
            <PlusIcon className="size-4" />
            Tambah Lembaga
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
          title="Daftar Lembaga"
          description="Sekolah dan posyandu yang menjadi mitra SPPG."
          searchPlaceholder="Cari nama atau alamat lembaga..."
          pageSize={10}
        />
      )}

      <FormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Ubah Lembaga" : "Tambah Lembaga"}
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
          <FormField label="Nama Lembaga" className="sm:col-span-2">
            <Input
              required
              value={form.nama}
              onChange={(event) => setField("nama", event.target.value)}
            />
          </FormField>
          <FormField label="Tipe">
            <select
              className={selectClass}
              value={form.tipe}
              onChange={(event) => setField("tipe", event.target.value)}
            >
              <option value="sekolah">Sekolah</option>
              <option value="posyandu">Posyandu</option>
            </select>
          </FormField>
          <FormField label="Jenjang">
            <select
              className={selectClass}
              value={form.jenjang}
              onChange={(event) => setField("jenjang", event.target.value)}
            >
              <option value="">Pilih jenjang</option>
              {options?.jenjang.map((item) => (
                <option key={item.kode} value={item.kode}>
                  {item.nama}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Kategori Lembaga">
            <select
              className={selectClass}
              value={form.category_id}
              onChange={(event) => setField("category_id", event.target.value)}
            >
              <option value="">Pilih kategori</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nama}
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
          <FormField label="Alamat" className="sm:col-span-2">
            <Textarea
              value={form.alamat}
              onChange={(event) => setField("alamat", event.target.value)}
            />
          </FormField>
          <FormField label="Penanggung Jawab">
            <Input
              value={form.penanggung_jawab}
              onChange={(event) =>
                setField("penanggung_jawab", event.target.value)
              }
            />
          </FormField>
          <FormField label="Telepon">
            <Input
              value={form.telepon}
              onChange={(event) => setField("telepon", event.target.value)}
            />
          </FormField>
          <FormField label="Latitude">
            <Input
              value={form.latitude}
              onChange={(event) => setField("latitude", event.target.value)}
              placeholder="-7.19"
            />
          </FormField>
          <FormField label="Longitude">
            <Input
              value={form.longitude}
              onChange={(event) => setField("longitude", event.target.value)}
              placeholder="107.88"
            />
          </FormField>
          <label className="flex items-center gap-2 sm:col-span-2">
            <input
              type="checkbox"
              className="size-4 rounded border-gray-300 text-brand-500"
              checked={form.is_active}
              onChange={(event) => setField("is_active", event.target.checked)}
            />
            <span className="text-sm text-gray-700 dark:text-gray-300">
              Lembaga aktif
            </span>
          </label>
        </div>
      </FormModal>
    </div>
  );
}
