import { api } from "@/api";
import {
  AlertBanner,
  FormField,
  LoadingState,
  PageHeading,
} from "@/components/sppg/common";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import FormModal from "@/components/sppg/form-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PencilIcon, PlusIcon, TrashBinIcon } from "@/icons";
import { PageMeta } from "@/components/shared/page-meta";
import type { Beneficiary, OptionsData } from "@/pages/sppg/types";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<Beneficiary>();

const selectClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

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

export default function Beneficiaries() {
  const [rows, setRows] = useState<Beneficiary[]>([]);
  const [options, setOptions] = useState<OptionsData | null>(null);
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
      const [beneficiaries, optionData] = await Promise.all([
        api.beneficiaries(),
        api.options(),
      ]);
      setRows(beneficiaries.data);
      setOptions(optionData);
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
    setForm({
      ...emptyForm,
      institution_id: options?.institutions[0]
        ? String(options.institutions[0].id)
        : "",
      kategori: options?.penerima[0]?.kode ?? "",
    });
    setNotice(null);
    setFormOpen(true);
  };

  const openEdit = (row: Beneficiary) => {
    setEditingId(row.id);
    setForm(toForm(row));
    setNotice(null);
    setFormOpen(true);
  };

  const remove = async (row: Beneficiary) => {
    if (!window.confirm(`Hapus penerima "${row.nama}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      await api.deleteBeneficiary(row.id);
      setNotice(`Penerima "${row.nama}" dihapus.`);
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
        await api.updateBeneficiary(editingId, payload);
        setNotice("Data penerima diperbarui.");
      } else {
        await api.createBeneficiary(payload);
        setNotice("Penerima baru ditambahkan.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data.");
    } finally {
      setSaving(false);
    }
  };

  const setField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const columns = helper.columns([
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
            {value === "aktif" ? "Aktif" : value}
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
        title="Penerima Manfaat — SPPG Samarang"
        description="Kelola data penerima manfaat"
      />
      <PageHeading
        title="Penerima Manfaat"
        description={`${rows.length} data penerima · gunakan pencarian, sorting, dan pagination pada tabel.`}
        action={
          <Button
            onClick={openCreate}
            disabled={!options}
            className="shrink-0"
          >
            <PlusIcon className="size-4" />
            Tambah Penerima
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
          title="Daftar Penerima"
          description="Klik header kolom untuk mengurutkan data."
          searchPlaceholder="Cari nama, NIK, NISN, atau lembaga..."
          pageSize={10}
        />
      )}

      <FormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Ubah Penerima" : "Tambah Penerima"}
        description="Lengkapi data sesuai identitas penerima."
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
          <FormField label="Nama" className="sm:col-span-2">
            <Input
              required
              value={form.nama}
              onChange={(event) => setField("nama", event.target.value)}
            />
          </FormField>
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
          <FormField label="Jenis Kelamin">
            <select
              className={selectClass}
              value={form.jenis_kelamin}
              onChange={(event) => setField("jenis_kelamin", event.target.value)}
            >
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </FormField>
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
          <FormField label="NIK">
            <Input value={form.nik} onChange={(event) => setField("nik", event.target.value)} />
          </FormField>
          <FormField label="NISN">
            <Input value={form.nisn} onChange={(event) => setField("nisn", event.target.value)} />
          </FormField>
          <FormField label="Kelas">
            <Input
              type="number"
              min={1}
              max={12}
              value={form.kelas}
              onChange={(event) => setField("kelas", event.target.value)}
            />
          </FormField>
          <FormField label="Jurusan">
            <Input
              value={form.jurusan}
              onChange={(event) => setField("jurusan", event.target.value)}
            />
          </FormField>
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
            />
          </FormField>
        </div>
      </FormModal>
    </div>
  );
}
