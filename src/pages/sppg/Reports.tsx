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
import { EyeIcon, PlusIcon } from "@/icons";
import type { DailyReport, DailyReportDetail } from "@/pages/sppg/types";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<DailyReport>();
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

function todayString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function parseKategori(value: unknown): Record<string, number> {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as Record<string, number>;
    } catch {
      return {};
    }
  }
  if (value && typeof value === "object") {
    return value as Record<string, number>;
  }
  return {};
}

function formatTanggal(value: unknown): string {
  if (!value) return "-";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function hariTanggal(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", {
    weekday: "long",
    timeZone: "Asia/Jakarta",
  });
}

function formatDateTime(value: unknown): string {
  if (!value) return "-";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function Reports() {
  const [rows, setRows] = useState<DailyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tanggal: todayString(),
    sumber: "manual",
    catatan: "",
  });
  const [detail, setDetail] = useState<{
    report: DailyReport;
    details: DailyReportDetail[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.dailyReports();
      setRows(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat laporan.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openDetail = async (row: DailyReport) => {
    setDetailLoading(true);
    setError(null);
    try {
      const result = await api.dailyReportDetail(row.id);
      setDetail(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat detail.");
    } finally {
      setDetailLoading(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await api.saveDailyReport(form);
      setNotice(`Snapshot tersimpan. Total ${result.total} penerima.`);
      setSaveOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan snapshot.");
    } finally {
      setSaving(false);
    }
  };

  const columns = helper.columns([
    helper.accessor("tanggal", {
      id: "tanggal",
      header: "Tanggal",
      cell: (info) => (
        <div>
          <span className="font-medium text-gray-800 dark:text-white/90">
            {formatTanggal(info.getValue())}
          </span>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {hariTanggal(info.getValue())}
          </p>
        </div>
      ),
    }),
    helper.accessor("total", {
      id: "total",
      header: "Total",
      cell: (info) => (
        <span className="font-semibold text-brand-600 dark:text-brand-400">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("sumber", {
      id: "sumber",
      header: "Sumber",
      cell: (info) => <Badge size="sm" variant="light">{info.getValue()}</Badge>,
    }),
    helper.accessor("saved_by_name", {
      id: "saved_by_name",
      header: "Petugas",
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("saved_at", {
      id: "saved_at",
      header: "Waktu Simpan",
      cell: (info) => formatDateTime(info.getValue()),
    }),
    helper.display({
      id: "actions",
      header: "Aksi",
      cell: (info) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => void openDetail(info.row.original)}
        >
          <EyeIcon className="size-4" />
          Detail
        </Button>
      ),
    }),
  ]);

  const detailKategori = detail
    ? parseKategori(detail.report.kategori_json)
    : {};

  return (
    <div>
      <PageMeta
        title="Riwayat Harian — SPPG Samarang"
        description="Riwayat snapshot penerima manfaat"
      />
      <PageHeading
        title="Riwayat Harian"
        description="Simpan snapshot hari ini dan lihat rincian per lembaga."
        action={
          <Button
            onClick={() => {
              setForm((prev) => ({ ...prev, tanggal: todayString() }));
              setSaveOpen(true);
            }}
          >
            <PlusIcon className="size-4" />
            Simpan Snapshot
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
          title="Riwayat Laporan"
          description="Klik header untuk sorting; gunakan pencarian untuk filter cepat."
          searchPlaceholder="Cari tanggal, sumber, atau petugas..."
          pageSize={10}
        />
      )}

      <FormModal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Simpan Snapshot Harian"
        description="Data diambil langsung dari recipients aktif saat ini."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSaveOpen(false)}
            >
              Batal
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Snapshot"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tanggal">
            <Input
              type="date"
              value={form.tanggal}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, tanggal: event.target.value }))
              }
            />
          </FormField>
          <FormField label="Sumber">
            <select
              className={selectClass}
              value={form.sumber}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, sumber: event.target.value }))
              }
            >
              <option value="manual">Manual</option>
              <option value="otomatis">Otomatis</option>
            </select>
          </FormField>
          <FormField label="Catatan" className="sm:col-span-2">
            <Textarea
              value={form.catatan}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, catatan: event.target.value }))
              }
              placeholder="Catatan opsional"
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={`Detail Laporan ${detail?.report.tanggal ?? ""}`}
        description={
          detail
            ? `Total ${detail.report.total} penerima · ${detail.details.length} lembaga`
            : undefined
        }
        className="max-w-5xl"
        footer={
          <Button type="button" variant="outline" onClick={() => setDetail(null)}>
            Tutup
          </Button>
        }
      >
        {detailLoading && <LoadingState label="Memuat detail..." />}
        {detail && !detailLoading && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-9">
              {Object.entries(GRUP_LABELS).map(([kode, label]) => (
                <div
                  key={kode}
                  className="rounded-xl border border-gray-100 p-3 dark:border-gray-800"
                >
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {label}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-gray-800 dark:text-white/90">
                    {detailKategori[kode] ?? 0}
                  </p>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500 uppercase dark:bg-white/5 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 text-start">Lembaga</th>
                    <th className="px-4 py-3 text-start">Tipe</th>
                    <th className="px-4 py-3 text-end">TK/PAUD</th>
                    <th className="px-4 py-3 text-end">Kelas 1-3</th>
                    <th className="px-4 py-3 text-end">Kelas 4-6</th>
                    <th className="px-4 py-3 text-end">SMK</th>
                    <th className="px-4 py-3 text-end">Guru</th>
                    <th className="px-4 py-3 text-end">Balita</th>
                    <th className="px-4 py-3 text-end">Bumil</th>
                    <th className="px-4 py-3 text-end">Busui</th>
                    <th className="px-4 py-3 text-end">Kader</th>
                    <th className="px-4 py-3 text-end">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {detail.details.map((item) => (
                    <tr
                      key={item.id}
                      className="text-gray-700 dark:text-gray-300"
                    >
                      <td className="px-4 py-3 font-medium">
                        {item.institution_nama ?? "-"}
                      </td>
                      <td className="px-4 py-3">{item.institution_tipe ?? "-"}</td>
                      <td className="px-4 py-3 text-end">{item.tk_paud}</td>
                      <td className="px-4 py-3 text-end">
                        {item.kelas_1 + item.kelas_2 + item.kelas_3}
                      </td>
                      <td className="px-4 py-3 text-end">
                        {item.kelas_4 + item.kelas_5 + item.kelas_6}
                      </td>
                      <td className="px-4 py-3 text-end">{item.smk}</td>
                      <td className="px-4 py-3 text-end">{item.guru}</td>
                      <td className="px-4 py-3 text-end">{item.balita}</td>
                      <td className="px-4 py-3 text-end">{item.bumil}</td>
                      <td className="px-4 py-3 text-end">{item.busui}</td>
                      <td className="px-4 py-3 text-end">{item.kader}</td>
                      <td className="px-4 py-3 text-end font-semibold">
                        {item.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}
