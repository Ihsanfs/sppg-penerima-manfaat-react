-- 001-trash-dan-status-lulus.sql
-- Diterapkan 2026-12-02 ke proyek Supabase pm-sppgsamarang
-- (mxuxyvqkowabydsscgth) lewat Management API.
--
-- 1. Sampah (Trash) untuk penerima manfaat: baris yang "dihapus" tidak
--    lagi di-DELETE dari tabel. Sebagai gantinya diisi deleted_at +
--    deleted_reason (+ deleted_by), status aslinya dipertahankan supaya
--    pemulihan mengembalikan keadaan semula. Semua query baca penerima
--    harus menyaring `deleted_at IS NULL` agar baris Sampah tidak masuk
--    hitungan, daftar, arsip, maupun ekspor.
-- 2. Status "lulus" diizinkan di database: antarmuka sudah lama
--    menawarkan Lulus di filter dan form ubah, tetapi CHECK constraint
--    hanya mengizinkan aktif/non_aktif/pindah sehingga menyimpan Lulus
--    selalu gagal dengan error server. Constraint diperluas, bukan
--    statusnya yang dihapus dari antarmuka.
ALTER TABLE public.beneficiaries
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_reason text,
  ADD COLUMN IF NOT EXISTS deleted_by bigint;

CREATE INDEX IF NOT EXISTS idx_beneficiaries_deleted_at
  ON public.beneficiaries (deleted_at) WHERE deleted_at IS NOT NULL;

ALTER TABLE public.beneficiaries DROP CONSTRAINT IF EXISTS beneficiaries_status_check;
ALTER TABLE public.beneficiaries ADD CONSTRAINT beneficiaries_status_check
  CHECK (status = ANY (ARRAY[
    'aktif'::character varying,
    'non_aktif'::character varying,
    'pindah'::character varying,
    'lulus'::character varying
  ]));
