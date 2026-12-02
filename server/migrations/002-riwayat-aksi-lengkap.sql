-- 002-riwayat-aksi-lengkap.sql
-- Diterapkan 2026-12-02 ke proyek Supabase pm-sppgsamarang
-- (mxuxyvqkowabydsscgth) lewat Management API.
--
-- Riwayat perubahan memakai aksi 'dipulihkan' (pulihkan penerima dari
-- Sampah), 'dinonaktifkan' (jadwal libur diterapkan), dan 'diaktifkan'
-- (jadwal libur selesai) — tetapi CHECK constraint warisan Laravel
-- hanya mengizinkan 'dibuat', 'diperbarui', 'dihapus'. Akibatnya ketiga
-- alur itu selalu gagal dengan error server (23514): pulihkan dari
-- Sampah mengembalikan 500 padahal barisnya sudah terpulihkan tanpa
-- riwayat, dan menerapkan jadwal libur gagal di penerima pertama lalu
-- mengulang kegagalan yang sama di setiap pemuatan halaman. Perluas
-- CHECK supaya mencakup keenam aksi yang dipakai kode + antarmuka
-- (labelnya sudah ada di BeneficiaryHistory.tsx).
ALTER TABLE public.beneficiary_histories DROP CONSTRAINT IF EXISTS beneficiary_histories_aksi_check;
ALTER TABLE public.beneficiary_histories ADD CONSTRAINT beneficiary_histories_aksi_check
  CHECK (aksi = ANY (ARRAY[
    'dibuat'::character varying,
    'diperbarui'::character varying,
    'dihapus'::character varying,
    'dipulihkan'::character varying,
    'dinonaktifkan'::character varying,
    'diaktifkan'::character varying
  ]));
