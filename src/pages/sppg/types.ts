export type Beneficiary = {
  id: number;
  institution_id: number;
  nama: string;
  nik: string | null;
  nisn: string | null;
  jenis_kelamin: string;
  kategori: string;
  kelas: number | null;
  jurusan: string | null;
  status: string;
  bulan: number | null;
  tahun: number | null;
  keterangan: string | null;
  institution_nama?: string | null;
  institution_tipe?: string | null;
  created_at?: string;
  updated_at?: string;
  /** Sampah: terisi bila penerima dipindahkan ke Sampah (bukan dihapus). */
  deleted_at?: string | null;
  deleted_reason?: string | null;
  deleted_by?: number | null;
  deleted_by_name?: string | null;
};

export type Institution = {
  id: number;
  nama: string;
  tipe: string;
  jenjang: string | null;
  category_id: number | null;
  category_nama?: string | null;
  alamat: string | null;
  penanggung_jawab: string | null;
  telepon: string | null;
  urutan: number | null;
  is_active: boolean;
  latitude: number | string | null;
  longitude: number | string | null;
  jumlah_penerima?: number;
  created_at?: string;
  updated_at?: string;
};

export type Category = {
  id: number;
  kode: string;
  nama: string;
  jenis: string;
  grup: string | null;
  urutan: number | null;
  is_active: boolean;
  keterangan: string | null;
  has_class: boolean;
  usage_count?: number;
  institution_count?: number;
  created_at?: string;
  updated_at?: string;
};

export type DailyReport = {
  id: number;
  tanggal: string;
  sumber: string;
  saved_by: number | null;
  saved_by_name?: string | null;
  saved_at: string;
  catatan: string | null;
  total: number;
  total_sebelum?: number | null;
  selisih?: number | null;
  kategori_json?: Record<string, number> | string;
  [key: string]: unknown;
};

export type DailyReportDetailKey =
  | "tk_paud"
  | "kelas_1"
  | "kelas_2"
  | "kelas_3"
  | "kelas_4"
  | "kelas_5"
  | "kelas_6"
  | "smk"
  | "guru"
  | "balita"
  | "bumil"
  | "busui"
  | "kader";

export type DailyReportDetail = {
  id: number;
  daily_report_id: number;
  institution_id: number | null;
  institution_nama?: string | null;
  institution_tipe?: string | null;
  tk_paud: number;
  kelas_1: number;
  kelas_2: number;
  kelas_3: number;
  kelas_4: number;
  kelas_5: number;
  kelas_6: number;
  smk: number;
  guru: number;
  balita: number;
  bumil: number;
  busui: number;
  kader: number;
  total: number;
  kategori_json?: Record<string, number> | string;
};

export type AuditLog = {
  id: number;
  user_id: number | null;
  user_name?: string | null;
  tanggal_data?: string;
  aksi: string;
  sumber: string | null;
  total_sebelum: number | null;
  total_sesudah: number | null;
  selisih: number | null;
  catatan: string | null;
  created_at?: string;
  [key: string]: unknown;
};

export type SnapshotInstitution = {
  id: number;
  nama: string;
  tipe: string;
  jenjang: string | null;
  rincian: Record<string, number>;
  total: number;
  alamat: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
};

export type Snapshot = {
  totals: Record<string, number>;
  total: number;
  kategori_json: Record<string, number>;
  institusi: SnapshotInstitution[];
};

export type RekapItem = {
  kode: string;
  label: string;
  nilai: number;
};

export type PublicDashboardData = {
  profile: Record<string, unknown> | null;
  tanggal: string;
  snapshot: Snapshot;
  sekolah: SnapshotInstitution[];
  posyandu: SnapshotInstitution[];
  totalSekolah: number;
  totalPosyandu: number;
  jumlahLaki: number;
  jumlahPerempuan: number;
  savedToday: DailyReport | null;
  rekap: RekapItem[];
};

export type DashboardReportRow = {
  id: number;
  tanggal: string;
  total: number;
  sumber: string;
  saved_at: string | null;
  saved_by_name?: string | null;
};

export type AdminDashboardData = {
  snapshot: Snapshot;
  gender: { L: number; P: number };
  counts: {
    aktif: number;
    nonaktif: number;
    lembaga: number;
    kategori: number;
    laporan: number;
    sekolah: number;
    posyandu: number;
  };
  todayReport: DailyReport | null;
  recentReports: DashboardReportRow[];
  recent: DashboardReportRow[];
  rekap: RekapItem[];
};

export type OptionsData = {
  penerima: { kode: string; nama: string; grup: string | null }[];
  lembaga: { kode: string; nama: string }[];
  jenjang: { kode: string; nama: string }[];
  institutions: { id: number; nama: string; tipe: string }[];
};

export type GisInstitution = Pick<
  Institution,
  'id' | 'nama' | 'tipe' | 'jenjang' | 'alamat' | 'latitude' | 'longitude'
> & {
  jumlah: number;
  jenjang_label: string | null;
  distance: number | null;
};

export type GisData = {
  profile: Record<string, unknown> | null;
  institutions: GisInstitution[];
  stats: {
    totalInstitutions: number;
    totalBeneficiaries: number;
    maxDistance: number;
    avgDistance: number;
  };
};

export type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

export type DataPenerimaManfaatData = {
  profile: Record<string, unknown> | null;
  tanggal: string;
  bulan: string;
  isToday: boolean;
  noData: boolean;
  fallbackDate: string | null;
  savedToday: DailyReport | null;
  report: DailyReport | null;
  snapshot: Snapshot;
  gender: { laki: number; perempuan: number };
  calendar: { bulan: string; dates: string[] };
};

export type ServiceSchedule = {
  id: number;
  institution_id: number;
  institution_nama?: string | null;
  institution_tipe?: string | null;
  tipe: "libur_penuh" | "libur_sebagian";
  tanggal_libur: string;
  tanggal_aktif: string;
  kelas_libur: string[] | number[] | null;
  alasan: string | null;
  status: "terjadwal" | "diproses" | "selesai" | "dibatalkan";
  affected_beneficiary_ids: number[] | null;
  processed_at: string | null;
  restored_at: string | null;
};

export type ServiceScheduleOptions = {
  institutions: Array<{
    id: number;
    nama: string;
    tipe: string;
    jenjang: string | null;
  }>;
  kelas: number[];
};

export type WeeklyDay = {
  tanggal: string;
  hari: string;
  status: string;
  sumber: string | null;
  total: number | null;
  report_id: number | null;
};

export type WeeklyWorkday = {
  tanggal: string;
  hari: string;
  status: string;
  sumber: string;
  total: number;
  perubahan: number | null;
};

export type WeeklyReport = {
  minggu: string;
  akhirMinggu: string;
  days: WeeklyDay[];
  workdays: WeeklyWorkday[];
  sudahUpdate: number;
  otomatis: number;
  rataRata: number;
};

export type BeneficiaryHistoryRow = {
  id: number;
  beneficiary_id: number | null;
  user_id: number | null;
  user_name?: string | null;
  aksi: string;
  beneficiary_nama: string;
  institution_nama: string | null;
  kategori: string | null;
  tanggal: string;
  hari: string | null;
  alasan: string | null;
  perubahan: Record<string, unknown> | null;
  created_at: string;
};

export type SppgUserRow = {
  id: number;
  name: string;
  email: string;
  roles: string[] | null;
  created_at: string;
};

export type RoleOption = { id: number; name: string };

export type SppgProfileData = {
  id: number;
  nama: string;
  alamat: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  telepon: string | null;
  email: string | null;
  kepala_sppg: string | null;
  logo: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  updated_at?: string;
};

export type ImportResult = {
  dibuat: number;
  duplikat: number;
  gagal: number;
  total: number;
  errors: Array<{ baris: number; pesan: string }>;
  /** Lembaga yang mendapat baris baru — dipakai propagasi arsip. */
  institutions?: number[];
};

export type ManualBookData = {
  profile: Record<string, unknown> | null;
  jumlahPenerima: number;
  jumlahPenerimaAktif: number;
  jumlahLembaga: number;
  jumlahLaporan: number;
  jumlahRiwayat: number;
};
