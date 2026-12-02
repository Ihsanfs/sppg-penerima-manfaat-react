import { api } from "@/api";
import { LoadingState, PageHeading } from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AuditLog } from "@/pages/sppg/types";
import { useCallback, useEffect, useMemo, useState } from "react";

const helper = createSppgColumnHelper<AuditLog>();
const selectClass =
  "h-10 rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDate(value?: string | null) {
  if (!value) return "-";
  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
    "id-ID",
    { day: "2-digit", month: "short", year: "numeric" },
  );
}

const AKSI_LABEL: Record<string, string> = {
  simpan: "Simpan",
  update: "Update",
  otomatis: "Otomatis",
};

const SUMBER_LABEL: Record<string, string> = {
  manual: "Manual",
  otomatis: "Otomatis",
};

export default function AuditLogs() {
  const [rows, setRows] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aksi, setAksi] = useState("");
  const [sumber, setSumber] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    api
      .auditLogs()
      .then((result) => setRows(result.data))
      .catch((err: unknown) =>
        setError(toErrorMessage(err, "Gagal memuat log audit.")),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      if (aksi && row.aksi !== aksi) return false;
      if (sumber && row.sumber !== sumber) return false;
      const tanggal = row.tanggal_data ? String(row.tanggal_data).slice(0, 10) : "";
      if (dari && tanggal < dari) return false;
      if (sampai && tanggal > sampai) return false;
      return true;
    });
  }, [rows, aksi, sumber, dari, sampai]);

  const reset = () => {
    setAksi("");
    setSumber("");
    setDari("");
    setSampai("");
  };

  const columns = helper.columns([
    helper.accessor("created_at", {
      id: "created_at",
      header: "Waktu",
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {formatDateTime(info.getValue())}
        </span>
      ),
    }),
    helper.accessor("tanggal_data", {
      id: "tanggal_data",
      header: "Tanggal Data",
      cell: (info) => formatDate(info.getValue()),
    }),
    helper.accessor("aksi", {
      id: "aksi",
      header: "Aksi",
      cell: (info) => (
        <Badge size="sm" variant="light" color="info">
          {AKSI_LABEL[info.getValue()] ?? info.getValue()}
        </Badge>
      ),
    }),
    helper.accessor("sumber", {
      id: "sumber",
      header: "Sumber",
      cell: (info) => (
        <Badge
          size="sm"
          variant="light"
          color={info.getValue() === "manual" ? "success" : "gray"}
        >
          {SUMBER_LABEL[String(info.getValue())] ?? info.getValue() ?? "-"}
        </Badge>
      ),
    }),
    helper.accessor("user_name", {
      id: "user_name",
      header: "Pengguna",
      cell: (info) => info.getValue() || "Sistem",
    }),
    helper.accessor("total_sebelum", {
      id: "total_sebelum",
      header: "Sebelum",
      cell: (info) => info.getValue() ?? "-",
    }),
    helper.accessor("total_sesudah", {
      id: "total_sesudah",
      header: "Sesudah",
      cell: (info) => info.getValue() ?? "-",
    }),
    helper.accessor("selisih", {
      id: "selisih",
      header: "Selisih",
      cell: (info) => {
        const value = info.getValue();
        if (value === null || value === undefined)
          return <span className="text-gray-400">-</span>;
        if (value > 0)
          return (
            <Badge size="sm" variant="light" color="success">
              +{value}
            </Badge>
          );
        if (value < 0)
          return (
            <Badge size="sm" variant="light" color="error">
              {value}
            </Badge>
          );
        return (
          <Badge size="sm" variant="light" color="gray">
            0
          </Badge>
        );
      },
    }),
    helper.accessor("catatan", {
      id: "catatan",
      header: "Catatan",
      cell: (info) => (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {info.getValue() || "-"}
        </span>
      ),
    }),
  ]);

  return (
    <div>
      <PageMeta
        title="Log Audit — SPPG Samarang"
        description="Riwayat penyimpanan dan pembaruan laporan harian"
      />
      <PageHeading
        title="Log Audit"
        description="Catatan penyimpanan dan pembaruan laporan harian beserta selisihnya."
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => setError(null)}
        onRetry={() => load()}
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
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
            <option value="simpan">Simpan</option>
            <option value="update">Update</option>
            <option value="otomatis">Otomatis</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Sumber
          </span>
          <select
            className={selectClass}
            value={sumber}
            onChange={(event) => setSumber(event.target.value)}
          >
            <option value="">Semua sumber</option>
            <option value="manual">Manual</option>
            <option value="otomatis">Otomatis</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
            Dari tanggal data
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
            Sampai tanggal data
          </span>
          <Input
            type="date"
            value={sampai}
            onChange={(event) => setSampai(event.target.value)}
            className="h-10"
          />
        </label>
        <Button variant="outline" size="sm" onClick={reset}>
          Reset
        </Button>
      </div>

      {loading && rows.length === 0 ? (
        <LoadingState />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          title="Riwayat Log Audit"
          description={`${filtered.length} catatan ditampilkan.`}
          searchPlaceholder="Cari pengguna, aksi, atau catatan..."
          pageSize={15}
        />
      )}
    </div>
  );
}
