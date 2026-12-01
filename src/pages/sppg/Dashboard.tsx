import { api } from "@/api";
import {
  AlertBanner,
  LoadingState,
  PageHeading,
  StatCard,
} from "@/components/sppg/common";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  AdminDashboardData,
  DashboardReportRow,
} from "@/pages/sppg/types";
import { Link } from "react-router";
import { useEffect, useState } from "react";

const CHART_COLORS = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#6366f1",
];

function formatDate(value: string) {
  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
    "id-ID",
    { day: "numeric", month: "short", year: "numeric" },
  );
}

function hariOf(value: string) {
  return new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
    "id-ID",
    { weekday: "long" },
  );
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Donut({ data }: { data: { label: string; nilai: number }[] }) {
  const total = data.reduce((sum, item) => sum + item.nilai, 0);
  let offset = 0;
  return (
    <div>
      <div className="relative mx-auto size-52">
        <svg viewBox="0 0 42 42" className="size-full -rotate-90">
          <circle
            cx="21"
            cy="21"
            r="15.9155"
            fill="transparent"
            stroke="#e5e7eb"
            strokeWidth="6"
          />
          {data.map((item, index) => {
            const percent = total === 0 ? 0 : (item.nilai / total) * 100;
            const dash = `${percent} ${100 - percent}`;
            const element = (
              <circle
                key={item.label}
                cx="21"
                cy="21"
                r="15.9155"
                fill="transparent"
                stroke={CHART_COLORS[index % CHART_COLORS.length]}
                strokeWidth="6"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
              />
            );
            offset += percent;
            return element;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold text-gray-800 dark:text-white/90">
            {total}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Total PM
          </span>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2">
        {data.map((item, index) => (
          <div key={item.label} className="flex items-center gap-2 text-xs">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor: CHART_COLORS[index % CHART_COLORS.length],
              }}
            />
            <span className="flex-1 truncate text-gray-600 dark:text-gray-300">
              {item.label}
            </span>
            <span className="font-semibold text-gray-800 dark:text-white/90">
              {item.nilai}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .dashboard()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const reports: DashboardReportRow[] = data?.recentReports ?? data?.recent ?? [];
  const today = data?.todayReport ?? null;

  return (
    <div>
      <PageMeta title="Dashboard — SPPG Samarang" description="Ringkasan admin SPPG" />
      <PageHeading
        title="Ringkasan SPPG"
        description="Statistik terkini dari database penerima manfaat."
        action={
          <Button nativeButton={false} render={<Link to="/" />} variant="outline">
            Lihat dashboard publik
          </Button>
        }
      />

      <AlertBanner message={error} />
      {!data && !error && <LoadingState />}

      {data && (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total Penerima Manfaat"
              value={data.counts.aktif}
              hint="Status aktif"
            />
            <StatCard
              label="Laki-laki"
              value={data.gender.L}
              hint="Penerima aktif"
              accent="blue"
            />
            <StatCard
              label="Perempuan"
              value={data.gender.P}
              hint="Penerima aktif"
              accent="amber"
            />
            <StatCard
              label="Sekolah"
              value={data.counts.sekolah}
              hint="Lembaga aktif"
              accent="green"
            />
            <StatCard
              label="Posyandu"
              value={data.counts.posyandu}
              hint="Lembaga aktif"
              accent="green"
            />
            <StatCard
              label="Status Hari Ini"
              value={today ? today.total : "Belum disimpan"}
              hint={
                today
                  ? `${
                      today.sumber === "manual" ? "Manual" : "Otomatis"
                    } · ${formatDateTime(today.saved_at)}`
                  : "Belum ada laporan hari ini"
              }
              accent={today ? "brand" : "amber"}
            />
          </section>

          <section className="grid gap-6 xl:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/3 xl:col-span-2">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                Riwayat Simpan Terbaru
              </h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                6 laporan harian terakhir yang tersimpan.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs font-semibold text-gray-500 uppercase dark:border-gray-800 dark:text-gray-400">
                      <th className="px-2 py-2">Tanggal</th>
                      <th className="px-2 py-2 text-right">Total PM</th>
                      <th className="px-2 py-2">Sumber</th>
                      <th className="px-2 py-2">Disimpan</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {reports.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-2 py-8 text-center text-gray-500 dark:text-gray-400"
                        >
                          Belum ada laporan tersimpan.
                        </td>
                      </tr>
                    )}
                    {reports.map((report) => (
                      <tr
                        key={report.id}
                        className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                      >
                        <td className="px-2 py-2.5">
                          <p className="font-medium text-gray-800 dark:text-white/90">
                            {formatDate(report.tanggal)}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {hariOf(report.tanggal)}
                          </p>
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold text-gray-800 dark:text-white/90">
                          {report.total}
                        </td>
                        <td className="px-2 py-2.5">
                          <Badge
                            size="sm"
                            variant="light"
                            color={report.sumber === "manual" ? "success" : "gray"}
                          >
                            {report.sumber === "manual" ? "Manual" : "Otomatis"}
                          </Badge>
                        </td>
                        <td className="px-2 py-2.5 text-xs text-gray-500 dark:text-gray-400">
                          {formatDateTime(report.saved_at)}
                          {report.saved_by_name
                            ? ` · ${report.saved_by_name}`
                            : ""}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            nativeButton={false}
                            render={<Link to="/admin/reports" />}
                          >
                            Lihat
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/3">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                Komposisi Penerima Manfaat
              </h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                9 kelompok rekap tetap.
              </p>
              <div className="mt-5">
                <Donut data={data.rekap} />
              </div>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Link
              to="/admin/data-penerima-manfaat"
              className="rounded-2xl border border-gray-200 bg-white p-4 transition-colors hover:border-brand-300 dark:border-gray-800 dark:bg-white/3"
            >
              <p className="text-sm font-semibold text-gray-800 dark:text-white/90">
                Data Penerima Manfaat
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Snapshot harian dan arsip kalender.
              </p>
            </Link>
            <Link
              to="/admin/laporan-mingguan"
              className="rounded-2xl border border-gray-200 bg-white p-4 transition-colors hover:border-brand-300 dark:border-gray-800 dark:bg-white/3"
            >
              <p className="text-sm font-semibold text-gray-800 dark:text-white/90">
                Laporan Mingguan
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Rekap Senin–Jumat dan 20 hari kerja.
              </p>
            </Link>
            <Link
              to="/admin/gis"
              className="rounded-2xl border border-gray-200 bg-white p-4 transition-colors hover:border-brand-300 dark:border-gray-800 dark:bg-white/3"
            >
              <p className="text-sm font-semibold text-gray-800 dark:text-white/90">
                Peta &amp; Distribusi
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Jalur dan jarak pengantaran.
              </p>
            </Link>
            <Link
              to="/admin/impor-ekspor"
              className="rounded-2xl border border-gray-200 bg-white p-4 transition-colors hover:border-brand-300 dark:border-gray-800 dark:bg-white/3"
            >
              <p className="text-sm font-semibold text-gray-800 dark:text-white/90">
                Impor &amp; Ekspor
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Template dan data master CSV.
              </p>
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}
