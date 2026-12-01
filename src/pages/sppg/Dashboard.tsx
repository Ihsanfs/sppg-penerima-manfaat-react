import { api } from "@/api";
import {
  AlertBanner,
  LoadingState,
  PageHeading,
  StatCard,
} from "@/components/sppg/common";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminDashboardData, AuditLog } from "@/pages/sppg/types";
import { Link } from "react-router";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<AuditLog>();

const auditColumns = helper.columns([
  helper.accessor("aksi", {
    id: "aksi",
    header: "Aksi",
    cell: (info) => (
      <Badge size="sm" variant="light" color="primary">
        {String(info.getValue())}
      </Badge>
    ),
  }),
  helper.accessor("user_name", {
    id: "user_name",
    header: "Petugas",
    cell: (info) => info.getValue() || "-",
  }),
  helper.accessor("tanggal_data", {
    id: "tanggal_data",
    header: "Tanggal data",
    cell: (info) => String(info.getValue() ?? "-"),
  }),
  helper.accessor("total_sebelum", {
    id: "total_sebelum",
    header: "Sebelum",
    cell: (info) => Number(info.getValue() ?? 0),
  }),
  helper.accessor("total_sesudah", {
    id: "total_sesudah",
    header: "Sesudah",
    cell: (info) => Number(info.getValue() ?? 0),
  }),
  helper.accessor("selisih", {
    id: "selisih",
    header: "Selisih",
    cell: (info) => Number(info.getValue() ?? 0),
  }),
]);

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

  const maxRekap = Math.max(1, ...(data?.rekap.map((item) => item.nilai) ?? [1]));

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
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Penerima aktif" value={data.counts.aktif} hint="Status aktif" />
            <StatCard
              label="Lembaga"
              value={data.counts.lembaga}
              hint="Sekolah dan posyandu aktif"
              accent="blue"
            />
            <StatCard
              label="Kategori"
              value={data.counts.kategori}
              hint="Kategori aktif"
              accent="amber"
            />
            <StatCard
              label="Laporan harian"
              value={data.counts.laporan}
              hint="Snapshot tersimpan"
              accent="green"
            />
          </section>

          <section className="grid gap-6 xl:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/3 xl:col-span-2">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                Rekap Kategori
              </h3>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {data.rekap.map((item) => (
                  <div key={item.kode}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600 dark:text-gray-300">
                        {item.label}
                      </span>
                      <span className="font-semibold text-gray-800 dark:text-white/90">
                        {item.nilai}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${(item.nilai / maxRekap) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/3">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                Komposisi Gender
              </h3>
              <div className="mt-6 space-y-5">
                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-300">Laki-laki</span>
                    <span className="font-semibold">{data.gender.L}</span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{
                        width: `${(data.gender.L / Math.max(1, data.snapshot.total)) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-300">Perempuan</span>
                    <span className="font-semibold">{data.gender.P}</span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className="h-full rounded-full bg-pink-500"
                      style={{
                        width: `${(data.gender.P / Math.max(1, data.snapshot.total)) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="mt-8 grid grid-cols-2 gap-3">
                <Button size="sm" nativeButton={false} render={<Link to="/admin/beneficiaries" />}>
                  Penerima
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false} render={<Link to="/admin/reports" />}
                >
                  Laporan
                </Button>
              </div>
            </div>
          </section>

          <DataTable
            title="Aktivitas Terbaru"
            description="Riwayat penyimpanan snapshot dan perubahan data."
            data={data.recent}
            columns={auditColumns}
            searchPlaceholder="Cari aktivitas..."
            pageSize={6}
          />
        </div>
      )}
    </div>
  );
}
