import { api } from "@/api";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import { StatCard } from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/shared/page-meta";
import { useTranslations } from "@/i18n";
import type { SnapshotInstitution } from "@/pages/sppg/types";
import { useNavigate } from "react-router";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<SnapshotInstitution>();

const institutionColumns = helper.columns([
  helper.accessor("nama", {
    id: "nama",
    header: "Lembaga",
    cell: (info) => (
      <span className="font-medium text-gray-800 dark:text-white/90">
        {info.getValue()}
      </span>
    ),
  }),
  helper.accessor("jenjang", {
    id: "jenjang",
    header: "Jenjang",
    cell: (info) => info.getValue() || "-",
  }),
  helper.accessor("total", {
    id: "total",
    header: "Penerima",
    cell: (info) => (
      <span className="font-semibold text-brand-600 dark:text-brand-400">
        {info.getValue()}
      </span>
    ),
  }),
]);

function profileName(profile: Record<string, unknown> | null): string {
  if (!profile) return "SPPG Samarang";
  const keys = ["nama_sppg", "nama", "nama_instansi", "instansi"];
  for (const key of keys) {
    const value = profile[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "SPPG Samarang";
}

export default function PublicDashboard() {
  const navigate = useNavigate();
  const tError = useTranslations("errorModal");
  const [data, setData] = useState<Awaited<
    ReturnType<typeof api.publicDashboard>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .publicDashboard()
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        // Halaman publik: jangan pernah meneruskan pesan error mentah
        // (bisa berisi detail internal) — selalu pesan generik saja.
        if (active) setError(tError("generic"));
      })
      .finally(() => {
        if (active) return;
      });
    return () => {
      active = false;
    };
  }, [reloadKey, tError]);

  const tanggal = data
    ? new Date(`${data.tanggal}T00:00:00`).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-";

  const maxRekap = Math.max(1, ...(data?.rekap.map((item) => item.nilai) ?? [1]));

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <PageMeta
        title="Dashboard Publik — SPPG Samarang"
        description="Informasi agregat penerima manfaat SPPG Samarang"
      />

      <header className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-4">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-brand-500 text-lg font-bold text-white">
              S
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-brand-500 uppercase">
                {profileName(data?.profile ?? null)}
              </p>
              <h1 className="text-xl font-semibold text-gray-800 dark:text-white/90 sm:text-2xl">
                Dashboard Penerima Manfaat
              </h1>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Data agregat · {tanggal}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={() => navigate("/login")}>
            Area Admin
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        <ErrorModal
          open={error !== null}
          message={error ?? ""}
          onClose={() => setError(null)}
          onRetry={() => {
            setError(null);
            setReloadKey((key) => key + 1);
          }}
        />

        {!data && !error && (
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400">
            Memuat data publik...
          </div>
        )}

        {data && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Total penerima aktif"
                value={data.snapshot.total}
                hint="Seluruh lembaga"
              />
              <StatCard
                label="Sekolah"
                value={data.totalSekolah}
                hint={`${data.sekolah.length} lembaga`}
                accent="blue"
              />
              <StatCard
                label="Posyandu"
                value={data.totalPosyandu}
                hint={`${data.posyandu.length} lembaga`}
                accent="green"
              />
              <StatCard
                label="Laki-laki / Perempuan"
                value={`${data.jumlahLaki} / ${data.jumlahPerempuan}`}
                hint="Komposisi gender"
                accent="amber"
              />
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/3">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                  Rekap Kategori Penerima
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Ringkasan jumlah penerima berdasarkan kelompok kategori.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.rekap.map((item) => (
                  <div
                    key={item.kode}
                    className="rounded-xl border border-gray-100 p-4 dark:border-gray-800"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-gray-700 dark:text-gray-200">
                        {item.label}
                      </span>
                      <span className="font-semibold text-gray-800 dark:text-white/90">
                        {item.nilai}
                      </span>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{
                          width: `${Math.max(2, (item.nilai / maxRekap) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid gap-6 xl:grid-cols-2">
              <DataTable
                title="Sekolah"
                description="Jumlah penerima manfaat per sekolah."
                data={data.sekolah}
                columns={institutionColumns}
                searchPlaceholder="Cari sekolah..."
                pageSize={7}
              />
              <DataTable
                title="Posyandu"
                description="Jumlah penerima manfaat per posyandu."
                data={data.posyandu}
                columns={institutionColumns}
                searchPlaceholder="Cari posyandu..."
                pageSize={7}
              />
            </section>

            {data.savedToday && (
              <p className="text-center text-sm text-gray-500 dark:text-gray-400">
                Snapshot hari ini tersimpan pukul {data.savedToday.saved_at} · total{" "}
                {data.savedToday.total} penerima
              </p>
            )}

            <p className="pt-2 text-center text-xs text-gray-400 dark:text-gray-500">
              Halaman ini hanya menampilkan data agregat. Data identitas penerima
              tersedia di area admin.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
