import { api } from "@/api";
import { LoadingState } from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DownloadIcon } from "@/icons";
import type { ManualBookData } from "@/pages/sppg/types";
import { useCallback, useEffect, useState } from "react";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const STEPS = [
  {
    title: "Periksa data master",
    text: "Pastikan lembaga dan penerima manfaat sudah benar. Setiap perubahan wajib disertai alasan.",
  },
  {
    title: "Buka Data Penerima Manfaat",
    text: "Halaman LIVE menampilkan data hari ini per sekolah dan posyandu, lengkap dengan total kategori.",
  },
  {
    title: "Simpan snapshot harian",
    text: "Klik Simpan Data Hari Ini. Data tersimpan sebagai arsip tanggal tersebut.",
  },
  {
    title: "Cek arsip dan laporan",
    text: "Gunakan kalender untuk membuka tanggal lampau dan halaman Laporan Mingguan untuk rekap Senin–Jumat.",
  },
  {
    title: "Ekspor bila diperlukan",
    text: "Unduh CSV data penerima, lembaga, atau riwayat harian untuk arsip dan pelaporan.",
  },
];

const TOC = [
  {
    title: "Mengenal aplikasi & peran pengguna",
    text: "Tujuan, fitur utama, hak akses admin dan petugas.",
  },
  {
    title: "Login, dashboard, dan navigasi",
    text: "Cara masuk, membaca statistik, dan berpindah menu.",
  },
  {
    title: "Data penerima manfaat & snapshot",
    text: "Alur LIVE, penyimpanan harian, arsip kalender, carry-forward.",
  },
  {
    title: "Laporan mingguan & audit",
    text: "Rekap Senin–Jumat, 20 hari kerja, log audit laporan.",
  },
  {
    title: "Data master & impor/ekspor",
    text: "Template, kolom wajib, pencocokan data, penanganan error.",
  },
  {
    title: "Jejak perubahan penerima manfaat",
    text: "Alasan, tanggal, hari, pengguna, dan nilai sebelum/sesudah.",
  },
  {
    title: "Penjadwalan, troubleshooting, glosarium",
    text: "Scheduler, masalah umum, istilah, dan kontak pendukung.",
  },
];

const TAGS = [
  "Nama",
  "Lembaga",
  "Kategori",
  "Kelas",
  "Status",
  "NIK / NISN",
  "Alasan",
  "Tanggal & hari",
];

export default function ManualBook() {
  const [data, setData] = useState<ManualBookData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    api
      .manualBook()
      .then(setData)
      .catch((err: unknown) =>
        setError(toErrorMessage(err, "Gagal memuat manual book.")),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const profileName = String(
    (data?.profile as { nama?: string } | null)?.nama ?? "SPPG Samarang",
  );

  const cetakPdf = () => {
    if (!data) return;
    const stats = [
      ["Penerima Manfaat", data.jumlahPenerima],
      ["Status Aktif", data.jumlahPenerimaAktif],
      ["Lembaga", data.jumlahLembaga],
      ["Laporan Harian", data.jumlahLaporan],
      ["Riwayat Perubahan", data.jumlahRiwayat],
    ];
    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
<title>Manual Book ${esc(profileName)}</title>
<style>
@page { size: A4 portrait; margin: 14mm; }
body { font-family: Arial, sans-serif; font-size: 9.5pt; color: #1f2937; margin: 0; line-height: 1.55; }
.hero { background: #065f46; color: #fff; padding: 16pt; border-radius: 6pt; margin-bottom: 12pt; }
.eyebrow { font-size: 7pt; letter-spacing: .14em; text-transform: uppercase; opacity: .85; }
h1 { font-size: 16pt; margin: 3pt 0 0; }
.sub { font-size: 8.5pt; margin-top: 5pt; opacity: .92; }
.stats { width: 100%; border-collapse: collapse; margin-bottom: 12pt; }
.stats td { border: 0.6pt solid #e5e7eb; padding: 6pt; text-align: center; background: #f9fafb; }
.stats .lbl { font-size: 6.5pt; text-transform: uppercase; color: #6b7280; font-weight: bold; }
.stats .val { font-size: 13pt; font-weight: bold; margin-top: 2pt; }
h2 { font-size: 11pt; color: #065f46; border-bottom: 1pt solid #a7f3d0; padding-bottom: 3pt; margin: 14pt 0 7pt; }
.step { margin-bottom: 6pt; }
.step b { color: #065f46; }
.note { background: #ecfdf5; border-left: 3pt solid #059669; padding: 6pt 8pt; margin: 8pt 0; font-size: 8.5pt; }
.toc { margin-bottom: 4pt; }
.toc b { color: #065f46; }
</style></head><body>
<div class="hero">
  <div class="eyebrow">Manual Book &middot; ${esc(profileName)}</div>
  <h1>Panduan lengkap penggunaan aplikasi</h1>
  <div class="sub">Alur kerja data penerima manfaat, laporan harian, arsip kalender, laporan mingguan,
  impor &amp; ekspor CSV, serta jejak perubahan data.</div>
</div>
<table class="stats"><tr>${stats
      .map(
        ([label, value]) =>
          `<td><div class="lbl">${label}</div><div class="val">${value}</div></td>`,
      )
      .join("")}</tr></table>

<h2>1. Mengenal Aplikasi dan Peran Pengguna</h2>
<p>Aplikasi SPPG Samarang mengelola data penerima manfaat, laporan harian, arsip, laporan mingguan,
dan jejak perubahan. Peran <b>admin</b> dapat mengelola pengguna, profil, dan seluruh data;
peran <b>petugas</b> menjalankan operasional harian.</p>

<h2>2. Login, Dashboard, dan Navigasi</h2>
<p>Masuk menggunakan email dan kata sandi pada halaman login. Dashboard menampilkan statistik
penerima manfaat aktif, komposisi kategori, dan riwayat simpan terbaru. Sidebar terbagi menjadi
Operasional, Data Master, Laporan, dan Pengaturan.</p>

<h2>3. Alur Operasional Harian</h2>
${STEPS.map((step, index) => `<div class="step"><b>${index + 1}. ${step.title}.</b> ${step.text}</div>`).join("")}
<div class="note"><b>Otomatis:</b> setiap hari kerja pukul 01.00 WIB sistem membuat snapshot
carry-forward jika data hari tersebut belum ada. Sabtu dan Minggu dilewati.</div>

<h2>4. Data Master Lembaga dan Penerima Manfaat</h2>
<p>Kelola sekolah dan posyandu pada menu <b>Lembaga</b>, serta data penerima pada menu
<b>Penerima Manfaat</b>. Setiap perubahan data penerima wajib disertai alasan agar tercatat pada
riwayat perubahan.</p>

<h2>5. Laporan Mingguan, Arsip, dan Log Audit</h2>
<p>Halaman <b>Laporan Mingguan</b> merangkum status Senin–Jumat dan 20 hari kerja terakhir.
Arsip harian dibuka melalui kalender pada halaman Data Penerima Manfaat. Log audit mencatat
setiap penyimpanan dan pembaruan laporan harian.</p>

<h2>6. Impor dan Ekspor CSV</h2>
<p>Gunakan menu <b>Impor &amp; Ekspor</b> untuk mengunduh template, mengimpor data penerima
manfaat atau lembaga, serta mengekspor data master dan riwayat harian. Baris duplikat dilewati
dan setiap kegagalan dilaporkan per baris.</p>

<h2>7. Jejak Perubahan Penerima Manfaat</h2>
<p>Menu <b>Riwayat Perubahan</b> menampilkan aksi dibuat, diperbarui, dan dihapus, lengkap dengan
alasan, tanggal, hari, pengguna, serta nilai sebelum dan sesudah.</p>

<h2>8. Penjadwalan Otomatis dan Pemeliharaan</h2>
<p>Jadwal libur layanan diproses otomatis saat aplikasi dibuka pada tanggal yang ditentukan.
Penerima manfaat pada lembaga terkait dinonaktifkan sementara dan diaktifkan kembali pada
tanggal aktif.</p>

<h2>9. Penanganan Masalah dan Glosarium</h2>
<p><b>LIVE</b> menampilkan data aktif saat ini. <b>ARSIP</b> menampilkan snapshot tanggal lampau.
<b>Carry-forward</b> menyalin laporan terakhir ketika data tanggal tertentu belum tersedia.
Jika data tidak muncul, periksa filter tanggal, status lembaga, dan koneksi jaringan.</p>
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
        title="Manual Book — SPPG Samarang"
        description="Panduan lengkap penggunaan aplikasi SPPG Samarang"
      />
      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => setError(null)}
        onRetry={() => load()}
      />
      {loading && <LoadingState />}

      {data && (
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-600 to-emerald-400 p-6 text-white">
            <div className="absolute -top-10 -right-10 size-44 rounded-full bg-white/10" />
            <div className="relative">
              <p className="text-[0.68rem] font-bold tracking-[0.14em] uppercase opacity-85">
                Manual Book · {profileName}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Panduan lengkap penggunaan aplikasi
              </h1>
              <p className="mt-2 max-w-[62ch] text-sm leading-relaxed opacity-90">
                Alur kerja data penerima manfaat, laporan harian, arsip kalender,
                laporan mingguan, impor &amp; ekspor CSV, serta jejak perubahan
                data. Unduh versi PDF untuk dibaca offline, dicetak, atau
                dibagikan kepada petugas.
              </p>
              <div className="mt-4">
                <Button
                  onClick={cetakPdf}
                  className="bg-white text-emerald-700 hover:bg-emerald-50"
                >
                  <DownloadIcon className="size-4" />
                  Unduh Manual Book (PDF)
                </Button>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Penerima Manfaat", data.jumlahPenerima],
              ["Status Aktif", data.jumlahPenerimaAktif],
              ["Lembaga", data.jumlahLembaga],
              ["Laporan Harian", data.jumlahLaporan],
              ["Riwayat Perubahan", data.jumlahRiwayat],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-white/3"
              >
                <p className="text-[0.62rem] font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                  {label}
                </p>
                <p className="mt-0.5 text-2xl font-extrabold text-gray-800 dark:text-white/90">
                  {Number(value).toLocaleString("id-ID")}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Alur Kerja Harian
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Senin – Jumat
                </span>
              </div>
              <div className="space-y-3 p-4">
                {STEPS.map((step, index) => (
                  <div key={step.title} className="grid grid-cols-[1.6rem_1fr] gap-2.5">
                    <span className="flex size-6 items-center justify-center rounded-full bg-brand-50 text-xs font-extrabold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-gray-800 dark:text-white/90">
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                        {step.text}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="mt-3 rounded-lg bg-sky-50 px-3 py-2.5 text-xs leading-relaxed text-sky-800 dark:bg-sky-500/14 dark:text-sky-200">
                  <strong>Otomatis:</strong> setiap hari kerja pukul 01.00 WIB
                  sistem membuat snapshot carry-forward jika data hari tersebut
                  belum ada. Sabtu dan Minggu dilewati.
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Isi Manual Book
                </h2>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  PDF · A4
                </span>
              </div>
              <div className="space-y-1 p-4">
                {TOC.map((item, index) => (
                  <div
                    key={item.title}
                    className="grid grid-cols-[1.45rem_1fr] gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-gray-50 dark:hover:bg-white/4"
                  >
                    <span className="pt-0.5 text-[0.68rem] font-extrabold text-brand-600 dark:text-brand-400">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                        {item.title}
                      </p>
                      <p className="text-[0.7rem] leading-snug text-gray-500 dark:text-gray-400">
                        {item.text}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800 dark:bg-amber-500/14 dark:text-amber-200">
                  PDF dibuat dari data aplikasi saat ini: {profileName}. Unduh
                  ulang setelah ada perubahan besar agar isi manual tetap
                  mutakhir.
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
              <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                Jejak Perubahan Penerima Manfaat
              </h2>
              <Badge size="sm" variant="light" color="success">
                Aktif
              </Badge>
            </div>
            <div className="p-4">
              <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                Setiap penambahan, perubahan, dan penghapusan penerima manfaat
                dicatat otomatis. Catatan berisi tanggal, hari, waktu, pengguna,
                alasan, serta nilai sebelum dan sesudah. Buka menu{" "}
                <strong className="text-gray-700 dark:text-gray-200">
                  Laporan → Riwayat Perubahan
                </strong>
                .
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {TAGS.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-[0.66rem] font-bold text-gray-600 dark:bg-white/8 dark:text-gray-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
