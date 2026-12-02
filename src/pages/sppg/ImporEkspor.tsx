import { api, downloadUrl } from "@/api";
import {
  FormField,
  LoadingState,
  PageHeading,
} from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DownloadIcon, UploadIcon } from "@/icons";
import type { ImportResult } from "@/pages/sppg/types";
import { useEffect, useRef, useState } from "react";

type Kind = "beneficiaries" | "institutions";

const REQUIRED: Record<Kind, string[]> = {
  beneficiaries: ["nama_lembaga", "nama", "kategori", "jenis_kelamin"],
  institutions: ["nama", "tipe"],
};

const MATCH_NOTE: Record<Kind, string> = {
  beneficiaries:
    "Pencocokan data: NIK → NISN → lembaga + nama + kategori + kelas. Baris duplikat dilewati.",
  institutions:
    "Impor mencocokkan nama lembaga tanpa membedakan huruf besar/kecil. Baris duplikat dilewati.",
};

function filenameFromResponse(response: Response): string | null {
  const header = response.headers.get("content-disposition");
  if (!header) return null;
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(header);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1].replace(/"/g, ""));
  } catch {
    return match[1].replace(/"/g, "");
  }
}

/**
 * Unduh file ekspor lewat fetch+blob agar kegagalan (mis. sesi berakhir
 * atau server error) bisa ditangkap dan ditampilkan di modal error,
 * bukan gagal diam-diam seperti tautan <a> biasa.
 */
async function downloadExportFile(path: string, fallbackFilename: string) {
  const response = await fetch(downloadUrl(path));
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      message?: unknown;
    } | null;
    const message =
      typeof data?.message === "string" ? data.message : null;
    throw new Error(
      message ?? "Gagal mengunduh data ekspor. Silakan coba lagi.",
    );
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filenameFromResponse(response) ?? fallbackFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ImportCard({
  kind,
  title,
  subtitle,
  onImported,
}: {
  kind: Kind;
  title: string;
  subtitle: string;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  // Jalur ekspor terakhir yang gagal — dipakai tombol "Coba Lagi" di modal.
  const [failedExport, setFailedExport] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const templatePath =
    kind === "beneficiaries"
      ? "/template/beneficiaries"
      : "/template/institutions";
  const exportPath =
    kind === "beneficiaries"
      ? "/export/beneficiaries"
      : "/export/institutions";

  const handleFile = (selected: File | null) => {
    setError(null);
    setFailedExport(null);
    setResult(null);
    if (selected && !/\.(csv|txt)$/i.test(selected.name)) {
      setError("Gunakan file CSV. Unduh template lalu isi dengan Excel, simpan sebagai CSV.");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setFile(selected);
  };

  const downloadExport = async (path: string) => {
    setExportBusy(true);
    setError(null);
    setFailedExport(null);
    try {
      await downloadExportFile(
        path,
        kind === "beneficiaries" ? "penerima-manfaat.csv" : "lembaga.csv",
      );
    } catch (err) {
      setFailedExport(path);
      setError(
        toErrorMessage(err, "Gagal mengunduh data ekspor. Silakan coba lagi."),
      );
    } finally {
      setExportBusy(false);
    }
  };

  const submit = async () => {
    if (!file) {
      setError("Pilih file terlebih dahulu.");
      return;
    }
    setBusy(true);
    setError(null);
    setFailedExport(null);
    setResult(null);
    try {
      const csv = await file.text();
      const body = { csv, filename: file.name };
      const data =
        kind === "beneficiaries"
          ? await api.importBeneficiaries(body)
          : await api.importInstitutions(body);
      setResult(data);
      // Impor penerima baru mengubah data LIVE: arsip hari ini dan
      // sesudahnya ikut berubah (lembaga yang mendapat baris baru
      // dihitung ulang dari data aktif). Arsip sebelum hari ini tidak
      // disentuh.
      if (kind === "beneficiaries" && (data.institutions?.length ?? 0) > 0) {
        try {
          await api.refreshLiveArchives(data.institutions ?? []);
        } catch (err) {
          setError(
            toErrorMessage(
              err,
              "Impor berhasil, tetapi arsip hari ini gagal diperbarui.",
            ),
          );
        }
      }
      onImported();
    } catch (err) {
      setFailedExport(null);
      setError(toErrorMessage(err, "Gagal memproses file."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
      <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800">
        <div>
          <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
            {title}
          </h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {subtitle}
          </p>
        </div>
        <Badge size="sm" variant="light" color="gray">
          CSV
        </Badge>
      </div>

      <div className="space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          <a href={downloadUrl(templatePath)} download>
            <Button variant="outline" size="sm">
              <DownloadIcon className="size-4" />
              Template
            </Button>
          </a>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void downloadExport(exportPath)}
            disabled={exportBusy}
          >
            <DownloadIcon className="size-4" />
            Ekspor Data
          </Button>
        </div>

        <ErrorModal
          open={error !== null}
          message={error ?? ""}
          onClose={() => setError(null)}
          onRetry={
            failedExport
              ? () => void downloadExport(failedExport)
              : file
                ? () => void submit()
                : undefined
          }
        />

        <FormField label="Pilih file impor">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center transition-colors hover:border-brand-400 hover:bg-brand-50/40 dark:border-gray-700 dark:bg-white/3 dark:hover:border-brand-500">
            <UploadIcon className="size-6 text-gray-400" />
            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
              {file ? file.name : "Klik untuk memilih file CSV"}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Maksimal 2 MB. Baris kosong dilewati.
            </span>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </FormField>

        <div className="text-xs text-gray-500 dark:text-gray-400">
          <strong className="text-gray-700 dark:text-gray-200">
            Kolom wajib:
          </strong>{" "}
          {REQUIRED[kind].join(", ")}
          <br />
          {MATCH_NOTE[kind]}
        </div>

        <Button onClick={() => void submit()} disabled={busy || !file}>
          <UploadIcon className="size-4" />
          {busy
            ? "Memproses file..."
            : kind === "beneficiaries"
              ? "Impor Penerima Manfaat"
              : "Impor Lembaga"}
        </Button>

        {result && (
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-white/3">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-gray-800 dark:text-white/90">
                {kind === "beneficiaries"
                  ? "Hasil impor penerima manfaat"
                  : "Hasil impor lembaga"}
              </p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setResult(null)}
              >
                Tutup
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Baru (Dibuat)", value: result.dibuat, color: "success" as const },
                { label: "Duplikat (Dilewati)", value: result.duplikat, color: "warning" as const },
                { label: "Gagal", value: result.gagal, color: "error" as const },
                { label: "Total Baris", value: result.total, color: "gray" as const },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-gray-200 bg-white p-2.5 text-center dark:border-gray-700 dark:bg-gray-900"
                >
                  <p className="text-2xl font-extrabold text-gray-800 dark:text-white/90">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-[0.65rem] font-medium text-gray-500 dark:text-gray-400">
                    {stat.label}
                  </p>
                  <Badge size="sm" variant="light" color={stat.color} className="mt-1">
                    {stat.label.split(" ")[0]}
                  </Badge>
                </div>
              ))}
            </div>
            {result.errors.length > 0 && (
              <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                <p className="mb-2 font-bold">
                  Kesalahan ({result.errors.length})
                </p>
                <ul className="space-y-1">
                  {result.errors.map((item) => (
                    <li key={`${item.baris}-${item.pesan}`}>
                      Baris {item.baris}: {item.pesan}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ImporEkspor() {
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ penerima: 0, lembaga: 0 });
  const [error, setError] = useState<string | null>(null);
  // Jalur ekspor riwayat harian terakhir yang gagal — untuk "Coba Lagi".
  const [failedExport, setFailedExport] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    setFailedExport(null);
    try {
      const [beneficiaries, institutions] = await Promise.all([
        api.beneficiaries(),
        api.institutions(),
      ]);
      setCounts({
        penerima: beneficiaries.total,
        lembaga: institutions.data.length,
      });
    } catch (err) {
      setError(toErrorMessage(err, "Gagal memuat data."));
    } finally {
      setLoading(false);
    }
  };

  const downloadDailyReports = async () => {
    setError(null);
    setFailedExport(null);
    try {
      await downloadExportFile("/export/daily-reports", "riwayat-harian.csv");
    } catch (err) {
      setFailedExport("/export/daily-reports");
      setError(
        toErrorMessage(err, "Gagal mengunduh data ekspor. Silakan coba lagi."),
      );
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <PageMeta
        title="Impor & Ekspor — SPPG Samarang"
        description="Impor dan ekspor data penerima manfaat serta lembaga"
      />
      <PageHeading
        title="Impor & Ekspor"
        description="Tambah data massal dari file CSV dan unduh data master untuk pencadangan."
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => setError(null)}
        onRetry={
          failedExport
            ? () => void downloadDailyReports()
            : () => void load()
        }
      />
      {loading && <LoadingState />}

      {!loading && (
        <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
          <ImportCard
            kind="beneficiaries"
            title={`Penerima Manfaat (${counts.penerima})`}
            subtitle="Tambah data penerima manfaat sekaligus dari file CSV."
            onImported={() => void load()}
          />
          <ImportCard
            kind="institutions"
            title={`Lembaga (${counts.lembaga})`}
            subtitle="Tambah data sekolah dan posyandu sekaligus dari file CSV."
            onImported={() => void load()}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 xl:col-span-2 dark:border-gray-800 dark:bg-white/3">
            <div>
              <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                Riwayat Harian
              </h2>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Ekspor seluruh laporan harian yang sudah tersimpan beserta
                rincian per lembaga.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void downloadDailyReports()}
            >
              <DownloadIcon className="size-4" />
              Ekspor Riwayat Harian
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
