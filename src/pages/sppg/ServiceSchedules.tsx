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
import { PlusIcon } from "@/icons";
import type {
  ServiceSchedule,
  ServiceScheduleOptions,
} from "@/pages/sppg/types";
import { useCallback, useEffect, useState } from "react";

const helper = createSppgColumnHelper<ServiceSchedule>();
const selectClass =
  "h-11 w-full rounded-[10px] border border-gray-300 bg-white px-4 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

const STATUS_META: Record<
  ServiceSchedule["status"],
  { label: string; color: "warning" | "info" | "success" | "gray" }
> = {
  terjadwal: { label: "Terjadwal", color: "warning" },
  diproses: { label: "Sedang Libur", color: "info" },
  selesai: { label: "Selesai", color: "success" },
  dibatalkan: { label: "Dibatalkan", color: "gray" },
};

type FormState = {
  institution_id: string;
  tipe: "libur_penuh" | "libur_sebagian";
  tanggal_libur: string;
  tanggal_aktif: string;
  kelas_libur: string[];
  alasan: string;
};

function todayISO() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

function emptyForm(): FormState {
  const today = todayISO();
  return {
    institution_id: "",
    tipe: "libur_penuh",
    tanggal_libur: today,
    tanggal_aktif: today,
    kelas_libur: [],
    alasan: "",
  };
}

function toPayload(form: FormState): Partial<ServiceSchedule> {
  return {
    institution_id: Number(form.institution_id),
    tipe: form.tipe,
    tanggal_libur: form.tanggal_libur,
    tanggal_aktif: form.tanggal_aktif,
    kelas_libur: form.tipe === "libur_sebagian" ? form.kelas_libur : null,
    alasan: form.alasan.trim() || null,
  };
}

export default function ServiceSchedules() {
  const [rows, setRows] = useState<ServiceSchedule[]>([]);
  const [options, setOptions] = useState<ServiceScheduleOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [schedules, optionData] = await Promise.all([
        api.serviceSchedules(statusFilter || undefined),
        api.serviceScheduleOptions(),
      ]);
      setRows(schedules.data);
      setOptions(optionData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormOpen(true);
  };

  const openEdit = (row: ServiceSchedule) => {
    if (row.status !== "terjadwal") return;
    setEditingId(row.id);
    setForm({
      institution_id: String(row.institution_id),
      tipe: row.tipe,
      tanggal_libur: String(row.tanggal_libur).slice(0, 10),
      tanggal_aktif: String(row.tanggal_aktif).slice(0, 10),
      kelas_libur: (row.kelas_libur ?? []).map(String),
      alasan: row.alasan ?? "",
    });
    setFormOpen(true);
  };

  const submit = async () => {
    if (!form.institution_id) {
      setError("Lembaga wajib dipilih.");
      return;
    }
    if (form.tipe === "libur_sebagian" && form.kelas_libur.length === 0) {
      setError("Pilih minimal satu kelas yang libur.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingId) {
        await api.updateServiceSchedule(editingId, toPayload(form));
        setNotice("Jadwal libur berhasil diperbarui.");
      } else {
        await api.createServiceSchedule(toPayload(form));
        setNotice("Jadwal libur berhasil dibuat.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan jadwal.");
    } finally {
      setSaving(false);
    }
  };

  const apply = async (row: ServiceSchedule) => {
    if (
      !window.confirm(
        `${row.tipe === "libur_penuh" ? "Seluruh penerima" : "Penerima kelas terpilih"} di ${row.institution_nama ?? "lembaga ini"} akan dinonaktifkan sementara. Lanjutkan?`,
      )
    ) {
      return;
    }
    try {
      const result = await api.applyServiceSchedule(row.id);
      setNotice(`${result.affected} penerima manfaat dinonaktifkan sementara.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menerapkan libur.");
    }
  };

  const restore = async (row: ServiceSchedule) => {
    if (
      !window.confirm(
        "Penerima manfaat yang dinonaktifkan karena libur ini akan diaktifkan kembali. Lanjutkan?",
      )
    ) {
      return;
    }
    try {
      const result = await api.restoreServiceSchedule(row.id);
      setNotice(`${result.restored} penerima manfaat diaktifkan kembali.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengaktifkan kembali.");
    }
  };

  const remove = async (row: ServiceSchedule) => {
    if (!window.confirm(`Hapus jadwal libur untuk ${row.institution_nama ?? "lembaga ini"}?`)) {
      return;
    }
    try {
      await api.deleteServiceSchedule(row.id);
      setNotice("Jadwal libur berhasil dihapus.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus jadwal.");
    }
  };

  const columns = helper.columns([
    helper.accessor("institution_nama", {
      id: "institution_nama",
      header: "Lembaga",
      cell: (info) => (
        <div>
          <span className="font-medium text-gray-800 dark:text-white/90">
            {info.getValue() ?? "-"}
          </span>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {info.row.original.institution_tipe ?? ""}
          </p>
        </div>
      ),
    }),
    helper.accessor("tipe", {
      id: "tipe",
      header: "Tipe Libur",
      cell: (info) => {
        const row = info.row.original;
        return (
          <div>
            <Badge
              size="sm"
              variant="light"
              color={row.tipe === "libur_penuh" ? "error" : "warning"}
            >
              {row.tipe === "libur_penuh" ? "Libur Penuh" : "Libur Sebagian"}
            </Badge>
            {row.tipe === "libur_sebagian" &&
              Array.isArray(row.kelas_libur) &&
              row.kelas_libur.length > 0 && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Kelas {row.kelas_libur.map(String).join(", ")}
                </p>
              )}
          </div>
        );
      },
    }),
    helper.accessor("tanggal_libur", {
      id: "tanggal_libur",
      header: "Tanggal Libur",
      cell: (info) =>
        new Date(`${String(info.getValue()).slice(0, 10)}T00:00:00`).toLocaleDateString(
          "id-ID",
          { day: "numeric", month: "short", year: "numeric" },
        ),
    }),
    helper.accessor("tanggal_aktif", {
      id: "tanggal_aktif",
      header: "Aktif Kembali",
      cell: (info) =>
        new Date(`${String(info.getValue()).slice(0, 10)}T00:00:00`).toLocaleDateString(
          "id-ID",
          { day: "numeric", month: "short", year: "numeric" },
        ),
    }),
    helper.accessor("status", {
      id: "status",
      header: "Status",
      cell: (info) => {
        const meta = STATUS_META[info.getValue()];
        return (
          <Badge size="sm" variant="light" color={meta?.color ?? "gray"}>
            {meta?.label ?? info.getValue()}
          </Badge>
        );
      },
    }),
    helper.display({
      id: "dampak",
      header: "Dampak",
      cell: (info) =>
        `${(info.row.original.affected_beneficiary_ids ?? []).length} penerima`,
    }),
    helper.display({
      id: "aksi",
      header: "Aksi",
      cell: (info) => {
        const row = info.row.original;
        return (
          <div className="flex flex-wrap gap-1.5">
            {row.status === "terjadwal" && (
              <>
                <Button size="xs" variant="outline" onClick={() => openEdit(row)}>
                  Ubah
                </Button>
                <Button size="xs" onClick={() => apply(row)}>
                  Terapkan Libur
                </Button>
              </>
            )}
            {row.status === "diproses" && (
              <Button size="xs" onClick={() => restore(row)}>
                Aktifkan Kembali
              </Button>
            )}
            {row.status !== "diproses" && (
              <Button
                size="xs"
                variant="destructive"
                onClick={() => remove(row)}
              >
                Hapus
              </Button>
            )}
          </div>
        );
      },
    }),
  ]);

  return (
    <div>
      <PageMeta
        title="Jadwal Libur Layanan"
        description="Kelola libur penuh dan libur sebagian layanan SPPG"
      />
      <PageHeading
        title="Jadwal Libur Layanan"
        description="Libur penuh menonaktifkan seluruh penerima lembaga; libur sebagian hanya kelas terpilih. Status berubah otomatis mengikuti tanggal."
        action={
          <Button onClick={openCreate}>
            <PlusIcon className="size-4" />
            Tambah Jadwal
          </Button>
        }
      />

      <AlertBanner message={error} />
      {notice && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-500/10 dark:text-green-300">
          {notice}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Filter status:
        </span>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
        >
          <option value="">Semua</option>
          <option value="terjadwal">Terjadwal</option>
          <option value="diproses">Sedang Libur</option>
          <option value="selesai">Selesai</option>
          <option value="dibatalkan">Dibatalkan</option>
        </select>
      </div>

      {loading && rows.length === 0 ? (
        <LoadingState />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          title="Daftar Jadwal Libur"
          description="Jadwal diproses otomatis saat aplikasi dibuka pada tanggal yang ditentukan."
          searchPlaceholder="Cari lembaga atau alasan..."
          pageSize={10}
        />
      )}

      <FormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Ubah Jadwal Libur Layanan" : "Buat Jadwal Libur Layanan"}
        description="Pengaturan jadwal libur layanan."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Lembaga *">
            <select
              value={form.institution_id}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  institution_id: event.target.value,
                }))
              }
              className={selectClass}
            >
              <option value="">Pilih lembaga</option>
              {(options?.institutions ?? []).map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.nama} ({institution.tipe})
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Tipe Libur *">
            <select
              value={form.tipe}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  tipe: event.target.value as FormState["tipe"],
                }))
              }
              className={selectClass}
            >
              <option value="libur_penuh">
                Libur Penuh (Seluruh Lembaga)
              </option>
              <option value="libur_sebagian">
                Libur Sebagian (Hanya Kelas Tertentu)
              </option>
            </select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tanggal Libur *">
              <Input
                type="date"
                value={form.tanggal_libur}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    tanggal_libur: event.target.value,
                  }))
                }
              />
            </FormField>
            <FormField label="Tanggal Aktif Kembali *">
              <Input
                type="date"
                value={form.tanggal_aktif}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    tanggal_aktif: event.target.value,
                  }))
                }
              />
            </FormField>
          </div>
          <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">
            Tanggal penerima manfaat akan otomatis diaktifkan kembali.
          </p>

          {form.tipe === "libur_sebagian" && (
            <FormField label="Pilih Kelas Yang Libur *">
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                {(options?.kelas ?? [1, 2, 3, 4, 5, 6]).map((kelas) => {
                  const value = String(kelas);
                  const checked = form.kelas_libur.includes(value);
                  return (
                    <label
                      key={value}
                      className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            kelas_libur: event.target.checked
                              ? [...prev.kelas_libur, value]
                              : prev.kelas_libur.filter((item) => item !== value),
                          }))
                        }
                        className="size-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                      />
                      Kelas {value}
                    </label>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Hanya siswa dari kelas yang dipilih yang akan dinonaktifkan pada
                hari libur tersebut.
              </p>
            </FormField>
          )}

          <FormField label="Alasan Libur / Keterangan *">
            <Textarea
              rows={3}
              value={form.alasan}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, alasan: event.target.value }))
              }
              placeholder="Contoh: Libur nasional, kegiatan sekolah, dll."
            />
          </FormField>

          {editingId && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              Status jadwal tidak dapat diubah manual. Status berubah otomatis
              saat libur diterapkan atau diaktifkan kembali.
            </p>
          )}
        </div>
      </FormModal>
    </div>
  );
}
