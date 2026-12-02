import { api } from "@/api";
import { LoadingState, PageHeading } from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import FormModal from "@/components/sppg/form-modal";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EyeIcon } from "@/icons";
import type {
  BeneficiaryHistoryRow,
  SppgUserRow,
} from "@/pages/sppg/types";
import { useCallback, useEffect, useMemo, useState } from "react";

const helper = createSppgColumnHelper<BeneficiaryHistoryRow>();
const selectClass =
  "h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

const AKSI_LABEL: Record<string, string> = {
  dibuat: "Dibuat",
  diperbarui: "Diperbarui",
  dihapus: "Dihapus ke Sampah",
  dipulihkan: "Dipulihkan dari Sampah",
  dinonaktifkan: "Dinonaktifkan",
  diaktifkan: "Diaktifkan",
};

const AKSI_COLOR: Record<string, "success" | "warning" | "error" | "gray"> = {
  dibuat: "success",
  diperbarui: "warning",
  dihapus: "error",
  dipulihkan: "success",
  dinonaktifkan: "warning",
  diaktifkan: "success",
};

const FIELD_LABEL: Record<string, string> = {
  nama: "Nama",
  nik: "NIK",
  nisn: "NISN",
  jenis_kelamin: "Jenis Kelamin",
  kategori: "Kategori",
  kelas: "Kelas",
  jurusan: "Jurusan",
  status: "Status",
  bulan: "Bulan",
  tahun: "Tahun",
  keterangan: "Keterangan",
  institution_id: "ID Lembaga",
};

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

function formatDate(value?: string | null) {
  if (!value) return "-";
  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
    "id-ID",
    { day: "numeric", month: "short", year: "numeric" },
  );
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

type ChangeRow = { field: string; before: string; after: string };

function buildChanges(perubahan: Record<string, unknown> | null): ChangeRow[] {
  if (!perubahan) return [];
  const entries = Object.entries(perubahan);

  // "diperbarui": { field: { dari, ke } }
  const isDiff = entries.some(
    ([, value]) =>
      value &&
      typeof value === "object" &&
      (Object.hasOwn(value as object, "dari") ||
        Object.hasOwn(value as object, "ke")),
  );
  if (isDiff) {
    return entries.map(([field, value]) => {
      const diff = (value ?? {}) as { dari?: unknown; ke?: unknown };
      return {
        field: FIELD_LABEL[field] ?? field,
        before: displayValue(diff.dari),
        after: displayValue(diff.ke),
      };
    });
  }

  // "dibuat"/"dihapus": flat snapshot
  return entries.map(([field, value]) => ({
    field: FIELD_LABEL[field] ?? field,
    before: "—",
    after: displayValue(value),
  }));
}

export default function BeneficiaryHistory() {
  const [rows, setRows] = useState<BeneficiaryHistoryRow[]>([]);
  const [users, setUsers] = useState<SppgUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<BeneficiaryHistoryRow | null>(null);

  const [aksi, setAksi] = useState("");
  const [kategori, setKategori] = useState("");
  const [userId, setUserId] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.beneficiaryHistory({ limit: 300 }),
      api.users().catch(() => ({ data: [] as SppgUserRow[] })),
    ])
      .then(([history, userData]) => {
        setRows(history.data);
        setUsers(userData.data);
      })
      .catch((err: unknown) =>
        setError(toErrorMessage(err, "Gagal memuat riwayat perubahan.")),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      if (aksi && row.aksi !== aksi) return false;
      if (kategori && row.kategori !== kategori) return false;
      if (userId && String(row.user_id ?? "") !== userId) return false;
      const tanggal = row.tanggal ? String(row.tanggal).slice(0, 10) : "";
      if (dari && tanggal < dari) return false;
      if (sampai && tanggal > sampai) return false;
      return true;
    });
  }, [rows, aksi, kategori, userId, dari, sampai]);

  const reset = () => {
    setAksi("");
    setKategori("");
    setUserId("");
    setDari("");
    setSampai("");
  };

  const changes = detail ? buildChanges(detail.perubahan) : [];

  const columns = helper.columns([
    helper.accessor("created_at", {
      id: "created_at",
      header: "Waktu",
      cell: (info) => (
        <span className="font-medium whitespace-nowrap text-gray-800 dark:text-white/90">
          {formatDateTime(info.getValue())}
        </span>
      ),
    }),
    helper.accessor("tanggal", {
      id: "tanggal",
      header: "Tanggal",
      cell: (info) => formatDate(info.getValue()),
    }),
    helper.accessor("hari", {
      id: "hari",
      header: "Hari",
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("beneficiary_nama", {
      id: "beneficiary_nama",
      header: "Penerima Manfaat",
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
      cell: (info) => (
        <Badge size="sm" variant="light" color="gray">
          {info.getValue() || "-"}
        </Badge>
      ),
    }),
    helper.accessor("aksi", {
      id: "aksi",
      header: "Aksi",
      cell: (info) => (
        <Badge
          size="sm"
          variant="light"
          color={AKSI_COLOR[info.getValue()] ?? "gray"}
        >
          {AKSI_LABEL[info.getValue()] ?? info.getValue()}
        </Badge>
      ),
    }),
    helper.accessor("alasan", {
      id: "alasan",
      header: "Alasan",
      cell: (info) => (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {info.getValue() || "-"}
        </span>
      ),
    }),
    helper.accessor("user_name", {
      id: "user_name",
      header: "Oleh",
      cell: (info) => info.getValue() || "Sistem",
    }),
    helper.display({
      id: "actions",
      header: "Aksi",
      cell: (info) => (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Detail"
          onClick={() => setDetail(info.row.original)}
        >
          <EyeIcon className="size-4" />
        </Button>
      ),
    }),
  ]);

  return (
    <div>
      <PageMeta
        title="Riwayat Perubahan — SPPG Samarang"
        description="Jejak perubahan data penerima manfaat"
      />
      <PageHeading
        title="Riwayat Perubahan"
        description="Catatan penambahan, perubahan, dan penghapusan penerima manfaat."
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => setError(null)}
        onRetry={() => load()}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Aksi
          </span>
          <select
            className={selectClass}
            value={aksi}
            onChange={(event) => setAksi(event.target.value)}
          >
            <option value="">Semua aksi</option>
            <option value="dibuat">Dibuat</option>
            <option value="diperbarui">Diperbarui</option>
            <option value="dihapus">Dihapus</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Kategori
          </span>
          <Input
            value={kategori}
            onChange={(event) => setKategori(event.target.value)}
            placeholder="mis. balita"
            className="h-10"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Pengguna
          </span>
          <select
            className={selectClass}
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            <option value="">Semua pengguna</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Dari tanggal
          </span>
          <Input
            type="date"
            value={dari}
            onChange={(event) => setDari(event.target.value)}
            className="h-10"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Sampai tanggal
          </span>
          <Input
            type="date"
            value={sampai}
            onChange={(event) => setSampai(event.target.value)}
            className="h-10"
          />
        </label>
        <div className="sm:col-span-2 lg:col-span-5">
          <Button variant="outline" size="sm" onClick={reset}>
            Reset filter
          </Button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <LoadingState />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          title="Jejak Perubahan"
          description={`${filtered.length} catatan ditampilkan.`}
          searchPlaceholder="Cari penerima, lembaga, atau alasan..."
          pageSize={15}
        />
      )}

      <FormModal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Detail Riwayat Perubahan"
        description={detail ? formatDateTime(detail.created_at) : undefined}
        className="max-w-3xl"
        footer={
          <Button type="button" variant="outline" onClick={() => setDetail(null)}>
            Tutup
          </Button>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm sm:grid-cols-2 dark:border-gray-700 dark:bg-white/3">
              {[
                ["Penerima Manfaat", detail.beneficiary_nama],
                ["Lembaga", detail.institution_nama ?? "-"],
                ["Kategori", detail.kategori ?? "-"],
                [
                  "Aksi",
                  AKSI_LABEL[detail.aksi] ?? detail.aksi,
                ],
                [
                  "Tanggal Data",
                  `${formatDate(detail.tanggal)}${detail.hari ? ` (${detail.hari})` : ""}`,
                ],
                ["Dicatat", formatDateTime(detail.created_at)],
                ["Pengguna", detail.user_name || "Sistem"],
                ["ID Riwayat", String(detail.id)],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[0.68rem] font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                    {label}
                  </p>
                  <p className="mt-0.5 font-medium text-gray-800 dark:text-gray-200">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
              <p className="text-[0.68rem] font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                Alasan
              </p>
              <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
                {detail.alasan || "—"}
              </p>
            </div>

            <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-600 dark:border-gray-700 dark:bg-white/5 dark:text-gray-300">
                    <th className="px-3 py-2">Kolom</th>
                    <th className="px-3 py-2">Sebelum</th>
                    <th className="px-3 py-2">Sesudah</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.length === 0 && (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-3 py-6 text-center text-gray-500 dark:text-gray-400"
                      >
                        Tidak ada rincian perubahan.
                      </td>
                    </tr>
                  )}
                  {changes.map((change) => (
                    <tr
                      key={change.field}
                      className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                    >
                      <td className="px-3 py-2 font-medium whitespace-nowrap text-gray-700 dark:text-gray-300">
                        {change.field}
                      </td>
                      <td className="px-3 py-2 text-red-600 dark:text-red-400">
                        {change.before}
                      </td>
                      <td className="px-3 py-2 text-green-600 dark:text-green-400">
                        {change.after}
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
