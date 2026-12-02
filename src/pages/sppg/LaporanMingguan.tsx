import { api } from "@/api";
import { LoadingState, StatCard } from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WeeklyReport } from "@/pages/sppg/types";
import { useCallback, useEffect, useState } from "react";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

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

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function shiftWeek(minggu: string, delta: number) {
  const date = new Date(`${minggu}T00:00:00`);
  date.setDate(date.getDate() + delta * 7);
  return date.toLocaleDateString("en-CA");
}

const statusColor = (status: string): "success" | "warning" | "gray" => {
  if (status === "Sudah diupdate") return "success";
  if (status === "Otomatis (carry-forward)" || status === "Otomatis")
    return "warning";
  return "gray";
};

export default function LaporanMingguan() {
  const today = todayISO();
  const [minggu, setMinggu] = useState(today);
  const [data, setData] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback((value: string) => {
    setLoading(true);
    setError(null);
    api
      .laporanMingguan(value)
      .then((result) => {
        setData(result);
        setMinggu(result.minggu);
      })
      .catch((err: unknown) =>
        setError(toErrorMessage(err, "Gagal memuat laporan mingguan.")),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(minggu);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cetakPdf = () => {
    if (!data) return;
    const nama = String(
      (data as unknown as { profile?: { nama?: string } }).profile?.nama ??
        "SPPG Samarang",
    );
    const dayCards = data.days
      .map(
        (day) => `
        <div class="day">
          <div class="day-name">${day.hari}</div>
          <div class="day-date">${formatDate(day.tanggal)}</div>
          <div class="day-total">${day.total ?? "—"}</div>
          <div class="day-status"><span class="badge">${day.status}</span></div>
        </div>`,
      )
      .join("");

    const rows = data.workdays
      .map((workday) => {
        const change =
          workday.perubahan === null
            ? "—"
            : workday.perubahan > 0
              ? `+${workday.perubahan}`
              : String(workday.perubahan);
        return `<tr><td>${formatDate(workday.tanggal)}</td><td>${workday.hari}</td>
          <td>${workday.status}</td><td class="right">${workday.total}</td>
          <td class="right">${change}</td></tr>`;
      })
      .join("");

    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
<title>Laporan Mingguan ${data.minggu}</title>
<style>
@page { size: A4 portrait; margin: 12mm; }
body { font-family: Arial, sans-serif; font-size: 9pt; color: #1f2937; margin: 0; }
.head { border-bottom: 2pt solid #059669; padding-bottom: 6pt; margin-bottom: 10pt; }
.org { font-size: 13pt; font-weight: bold; color: #065f46; }
.title { font-size: 12pt; font-weight: bold; margin: 8pt 0 2pt; }
.meta { font-size: 8pt; color: #4b5563; margin-bottom: 10pt; }
.stats { width: 100%; border-collapse: collapse; margin-bottom: 10pt; }
.stats td { border: 0.6pt solid #e5e7eb; padding: 6pt; background: #f9fafb; width: 33%; }
.stats .label { font-size: 7pt; color: #6b7280; text-transform: uppercase; font-weight: bold; }
.stats .value { font-size: 12pt; font-weight: bold; margin-top: 2pt; }
.days { display: flex; gap: 6pt; margin-bottom: 10pt; }
.day { flex: 1; border: 0.6pt solid #e5e7eb; border-radius: 4pt; padding: 6pt; }
.day-name { font-size: 7pt; font-weight: bold; color: #6b7280; text-transform: uppercase; }
.day-date { font-size: 8pt; font-weight: bold; margin-top: 1pt; }
.day-total { font-size: 15pt; font-weight: bold; margin-top: 4pt; }
.badge { font-size: 7pt; background: #ecfdf5; color: #065f46; padding: 1pt 5pt; border-radius: 9999px; }
table.data { width: 100%; border-collapse: collapse; }
table.data th { background: #ecfdf5; color: #065f46; border: 0.6pt solid #a7f3d0; padding: 4pt; text-align: left; font-size: 8pt; }
table.data td { border: 0.6pt solid #e5e7eb; padding: 4pt; }
.right { text-align: right; }
.footer { margin-top: 12pt; border-top: 0.6pt solid #d1d5db; padding-top: 5pt; font-size: 7pt; color: #9ca3af; }
</style></head><body>
<div class="head"><div class="org">${esc(nama)}</div></div>
<div class="title">Laporan Mingguan</div>
<div class="meta">Periode: <strong>${formatDate(data.minggu)}</strong> – <strong>${formatDate(data.akhirMinggu)}</strong></div>
<table class="stats"><tr>
  <td><div class="label">Hari Sudah Diupdate</div><div class="value">${data.sudahUpdate} / 5</div></td>
  <td><div class="label">Hari Otomatis</div><div class="value">${data.otomatis} / 5</div></td>
  <td><div class="label">Rata-rata Total PM</div><div class="value">${data.rataRata}</div></td>
</tr></table>
<h2>Status Senin - Jumat</h2>
<div class="days">${dayCards}</div>
<h2>20 Hari Kerja Terakhir</h2>
<table class="data"><thead><tr><th>Tanggal</th><th>Hari</th><th>Status</th>
<th class="right">Total PM</th><th class="right">Perubahan</th></tr></thead>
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
        title="Laporan Mingguan — SPPG Samarang"
        description="Rekap status Senin–Jumat dan 20 hari kerja terakhir"
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => setError(null)}
        onRetry={() => load(minggu)}
      />

      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-white/90">
            Laporan Mingguan
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {data
              ? `${formatDate(data.minggu)} – ${formatDate(data.akhirMinggu)}`
              : "Memuat periode..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => load(shiftWeek(minggu, -1))}
          >
            Minggu Lalu
          </Button>
          <Input
            type="date"
            max={today}
            value={minggu}
            onChange={(event) => {
              const value = event.target.value;
              if (!value) return;
              load(value);
            }}
            className="w-auto"
          />
          <Button size="sm" variant="outline" onClick={() => load(today)}>
            Minggu Ini
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => load(shiftWeek(minggu, 1))}
          >
            Minggu Depan
          </Button>
          <Button size="sm" onClick={cetakPdf}>
            Cetak PDF
          </Button>
        </div>
      </div>

      {loading && !data && <LoadingState />}

      {data && (
        <div className="space-y-5">
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Hari Sudah Diupdate"
              value={`${data.sudahUpdate} / 5`}
              accent="green"
            />
            <StatCard
              label="Hari Otomatis"
              value={`${data.otomatis} / 5`}
              accent="amber"
            />
            <StatCard
              label="Rata-rata Total PM"
              value={data.rataRata}
              accent="brand"
            />
          </section>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
              <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                Status Senin - Jumat
              </h2>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Minggu {formatDate(data.minggu)}
              </span>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
              {data.days.map((day) => (
                <div
                  key={day.tanggal}
                  className="rounded-xl border border-gray-200 p-3 dark:border-gray-700"
                >
                  <p className="text-[0.68rem] font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                    {day.hari}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-gray-800 dark:text-white/90">
                    {formatDate(day.tanggal)}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-gray-800 dark:text-white/90">
                    {day.total ?? "—"}
                  </p>
                  <div className="mt-1">
                    <Badge size="sm" variant="light" color={statusColor(day.status)}>
                      {day.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
              <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                20 Hari Kerja Terakhir
              </h2>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Perubahan dari hari kerja sebelumnya
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">
                    <th className="px-4 py-2">Tanggal</th>
                    <th className="px-4 py-2">Hari</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2 text-right">Total PM</th>
                    <th className="px-4 py-2 text-right">Perubahan</th>
                  </tr>
                </thead>
                <tbody>
                  {data.workdays.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-gray-500 dark:text-gray-400"
                      >
                        Belum ada data.
                      </td>
                    </tr>
                  )}
                  {data.workdays.map((workday) => (
                    <tr
                      key={workday.tanggal}
                      className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                    >
                      <td className="px-4 py-2 text-gray-700 dark:text-gray-300">
                        {formatDate(workday.tanggal)}
                      </td>
                      <td className="px-4 py-2 text-gray-700 dark:text-gray-300">
                        {workday.hari}
                      </td>
                      <td className="px-4 py-2">
                        <Badge
                          size="sm"
                          variant="light"
                          color={statusColor(workday.status)}
                        >
                          {workday.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 text-right font-bold text-gray-800 dark:text-white/90">
                        {workday.total}
                      </td>
                      <td className="px-4 py-2 text-right font-semibold">
                        {workday.perubahan === null ? (
                          <span className="text-gray-400">—</span>
                        ) : workday.perubahan > 0 ? (
                          <span className="text-green-600">
                            +{workday.perubahan}
                          </span>
                        ) : workday.perubahan < 0 ? (
                          <span className="text-red-600">
                            {workday.perubahan}
                          </span>
                        ) : (
                          <span className="text-gray-500">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-gray-400">
            {formatLong(data.minggu)} — periode Senin sampai Jumat.
          </p>
        </div>
      )}
    </div>
  );
}
