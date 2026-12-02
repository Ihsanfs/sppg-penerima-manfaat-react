import { api } from "@/api";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import { StatCard } from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/shared/page-meta";
import { useTranslations } from "@/i18n";
import { DocIcon, GroupIcon, UserCircleIcon, UserIcon } from "@/icons";
import type { SnapshotInstitution } from "@/pages/sppg/types";
import { useNavigate } from "react-router";
import { useEffect, useRef, useState } from "react";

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

/** Hitung naik 0 → target; langsung ke target bila pengurangan gerak aktif. */
function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  const reduced = useRef(
    typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (reduced.current) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

/**
 * Format jam simpan (ISO dari server, UTC) menjadi jam WIB "20.01".
 * Kembalikan null bila nilainya kosong/tidak valid — pemanggil
 * menyembunyikan barisnya daripada menampilkan mentahan ISO.
 */
function formatWaktuWib(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

const fmt = (n: number) => n.toLocaleString("id-ID");

export default function PublicDashboard() {
  const navigate = useNavigate();
  const tError = useTranslations("errorModal");
  const t = useTranslations("publicDashboard");
  const [data, setData] = useState<Awaited<
    ReturnType<typeof api.publicDashboard>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [barsIn, setBarsIn] = useState(false);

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

  // Batang rekap melebar dari 0 begitu data tampil (transisi CSS).
  useEffect(() => {
    if (!data) return;
    const raf = requestAnimationFrame(() => setBarsIn(true));
    return () => cancelAnimationFrame(raf);
  }, [data]);

  const total = useCountUp(data?.snapshot.total ?? 0);
  const totalSekolah = useCountUp(data?.totalSekolah ?? 0);
  const totalPosyandu = useCountUp(data?.totalPosyandu ?? 0);
  const jumlahLaki = useCountUp(data?.jumlahLaki ?? 0);
  const jumlahPerempuan = useCountUp(data?.jumlahPerempuan ?? 0);

  const tanggal = data
    ? new Date(`${data.tanggal}T00:00:00`).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-";

  const savedAt = formatWaktuWib(data?.savedToday?.saved_at);
  const maxRekap = Math.max(1, ...(data?.rekap.map((item) => item.nilai) ?? [1]));

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <PageMeta
        title="Dashboard Publik — SPPG Samarang"
        description="Informasi agregat penerima manfaat SPPG Samarang"
      />

      <header className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="animate-rise mx-auto flex max-w-7xl flex-col gap-4 px-5 py-5 motion-reduce:animate-none sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-lg font-bold text-white shadow-theme-xs">
              S
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wide text-brand-500 uppercase">
                {profileName(data?.profile ?? null)}
              </p>
              <h1 className="text-xl font-semibold text-gray-800 dark:text-white/90 sm:text-2xl">
                Dashboard Penerima Manfaat
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                <span>
                  Data agregat · {tanggal}
                </span>
                {data && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:bg-green-500/15 dark:text-green-400">
                    <span className="size-1.5 animate-pulse rounded-full bg-green-500" />
                    {t("liveBadge")}
                  </span>
                )}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => navigate("/login")}
          >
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
          <div
            role="status"
            className="animate-rise space-y-6 motion-reduce:animate-none"
          >
            <span className="sr-only">Memuat data publik...</span>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3"
                />
              ))}
            </div>
            <div className="h-56 animate-pulse rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3" />
            <div className="grid gap-6 xl:grid-cols-2">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-72 animate-pulse rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3"
                />
              ))}
            </div>
          </div>
        )}

        {data && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div
                className="animate-rise motion-reduce:animate-none"
                style={{ animationDelay: "0ms" }}
              >
                <div className="h-full transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transform-none">
                  <StatCard
                    label="Total penerima aktif"
                    value={fmt(total)}
                    hint="Seluruh lembaga"
                    icon={<GroupIcon className="size-5" />}
                  />
                </div>
              </div>
              <div
                className="animate-rise motion-reduce:animate-none"
                style={{ animationDelay: "80ms" }}
              >
                <div className="h-full transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transform-none">
                  <StatCard
                    label="Sekolah"
                    value={fmt(totalSekolah)}
                    hint={`${data.sekolah.length} lembaga`}
                    accent="blue"
                    icon={<DocIcon className="size-5" />}
                  />
                </div>
              </div>
              <div
                className="animate-rise motion-reduce:animate-none"
                style={{ animationDelay: "160ms" }}
              >
                <div className="h-full transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transform-none">
                  <StatCard
                    label="Posyandu"
                    value={fmt(totalPosyandu)}
                    hint={`${data.posyandu.length} lembaga`}
                    accent="green"
                    icon={<UserCircleIcon className="size-5" />}
                  />
                </div>
              </div>
              <div
                className="animate-rise motion-reduce:animate-none"
                style={{ animationDelay: "240ms" }}
              >
                <div className="h-full transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transform-none">
                  <StatCard
                    label="Laki-laki / Perempuan"
                    value={`${fmt(jumlahLaki)} / ${fmt(jumlahPerempuan)}`}
                    hint="Komposisi gender"
                    accent="amber"
                    icon={<UserIcon className="size-5" />}
                  />
                </div>
              </div>
            </section>

            <section
              className="animate-rise rounded-2xl border border-gray-200 bg-white p-6 motion-reduce:animate-none dark:border-gray-800 dark:bg-white/3"
              style={{ animationDelay: "120ms" }}
            >
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                  Rekap Kategori Penerima
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Ringkasan jumlah penerima berdasarkan kelompok kategori.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.rekap.map((item, index) => (
                  <div
                    key={item.kode}
                    className="animate-rise rounded-xl border border-gray-100 p-4 transition-all duration-300 motion-reduce:animate-none hover:-translate-y-0.5 hover:shadow-theme-xs motion-reduce:transform-none dark:border-gray-800"
                    style={{ animationDelay: `${160 + index * 60}ms` }}
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-gray-700 dark:text-gray-200">
                        {item.label}
                      </span>
                      <span className="font-semibold text-gray-800 tabular-nums dark:text-white/90">
                        {fmt(item.nilai)}
                      </span>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                      <div
                        className="h-full rounded-full bg-brand-500 transition-[width] duration-700 ease-out motion-reduce:transition-none"
                        style={{
                          width: barsIn
                            ? `${Math.max(2, (item.nilai / maxRekap) * 100)}%`
                            : "2%",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section
              className="animate-rise grid gap-6 motion-reduce:animate-none xl:grid-cols-2"
              style={{ animationDelay: "200ms" }}
            >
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

            {data.savedToday && savedAt && (
              <p className="animate-rise text-center text-sm text-gray-500 motion-reduce:animate-none dark:text-gray-400">
                Snapshot hari ini tersimpan pukul {savedAt} · total{" "}
                {fmt(data.savedToday.total)} penerima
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
