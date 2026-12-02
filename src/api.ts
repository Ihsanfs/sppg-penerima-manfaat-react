import type {
  AdminDashboardData,
  AuditLog,
  Beneficiary,
  BeneficiaryHistoryRow,
  Category,
  DailyReport,
  DailyReportDetail,
  DailyReportDetailKey,
  DataPenerimaManfaatData,
  GisData,
  ImportResult,
  Institution,
  ManualBookData,
  OptionsData,
  Paginated,
  PublicDashboardData,
  RoleOption,
  ServiceSchedule,
  ServiceScheduleOptions,
  SnapshotInstitution,
  SppgProfileData,
  SppgUserRow,
  WeeklyReport,
} from "@/pages/sppg/types";

const TOKEN_KEY = "sppg_token";
const USER_KEY = "sppg_user";

export type SppgUser = {
  id: number;
  name: string;
  email: string;
};

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser(): SppgUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SppgUser) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: SppgUser): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 20000,
  );

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      credentials: "same-origin",
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    throw new Error(
      aborted
        ? "Permintaan melebihi batas waktu. Silakan coba lagi."
        : "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.",
      { cause: error },
    );
  } finally {
    window.clearTimeout(timeout);
  }

  if (response.status === 401 && path !== "/auth/login") {
    clearToken();
    try {
      sessionStorage.setItem(
        "sppg_flash",
        "Sesi Anda berakhir. Silakan login kembali.",
      );
    } catch {
      // sessionStorage bisa tidak tersedia pada mode privasi.
    }
    if (window.location.pathname.startsWith("/admin")) {
      window.location.href = "/login";
    }
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message =
      typeof data.message === "string"
        ? data.message
        : response.status === 403
          ? "Anda tidak memiliki akses untuk tindakan ini."
          : `Permintaan gagal (${response.status})`;
    throw new Error(message);
  }
  return data as T;
}

export function downloadUrl(path: string): string {
  const token = getToken();
  if (!token) return `/api${path}`;
  const separator = path.includes("?") ? "&" : "?";
  return `/api${path}${separator}token=${encodeURIComponent(token)}`;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),

  publicDashboard: () => api.get<PublicDashboardData>("/public/dashboard"),
  login: (email: string, password: string) =>
    api.post<{ token: string; user: SppgUser }>("/auth/login", {
      email,
      password,
    }),
  dashboard: () => api.get<AdminDashboardData>("/dashboard"),
  options: () => api.get<OptionsData>("/options"),

  beneficiaries: () =>
    api.get<Paginated<Beneficiary>>("/beneficiaries?limit=100"),
  // Daftar penerima satu lembaga di dialog detail arsip — filter server-side
  // (kategori/jenis_kelamin/kelas/status) mengikuti pola beneficiariesPage,
  // agar filter berlaku ke seluruh data lembaga, bukan hanya halaman yang
  // sedang dimuat.
  beneficiariesByInstitution: (
    institutionId: number,
    page = 1,
    limit = 100,
    q = "",
    filters: {
      kategori?: string | string[];
      jenis_kelamin?: string;
      kelas?: string | string[];
      status?: string;
    } = {},
  ) =>
    api.get<Paginated<Beneficiary>>(
      `/beneficiaries?${api
        .buildBeneficiariesParams(
          { ...filters, q, institution_id: institutionId },
          page,
          limit,
        )
        .toString()}`,
    ),
  // Parameter filter/pencarian server-side untuk /beneficiaries.
  // Dipakai bersama oleh beneficiariesPage (satu halaman) dan
  // beneficiariesList (seluruh baris untuk cetak).
  buildBeneficiariesParams: (
    params: {
      q?: string;
      status?: string;
      institution_id?: string | number;
      kategori?: string | string[];
      jenis_kelamin?: string;
      kelas?: string | number | string[];
    },
    page: number,
    limit: number,
  ) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.status) search.set("status", params.status);
    if (
      params.institution_id !== undefined &&
      params.institution_id !== ""
    )
      search.set("institution_id", String(params.institution_id));
    // Daftar (array) dipakai dialog detail lembaga: kategorinya dibatasi ke
    // milik lembaga itu dan semuanya terpilih secara default — server
    // menerima kategori_in/kelas_in (dipisah koma).
    if (Array.isArray(params.kategori))
      search.set("kategori_in", params.kategori.join(","));
    else if (params.kategori) search.set("kategori", params.kategori);
    if (params.jenis_kelamin) search.set("jenis_kelamin", params.jenis_kelamin);
    if (Array.isArray(params.kelas))
      search.set("kelas_in", params.kelas.map(String).join(","));
    else if (params.kelas !== undefined && params.kelas !== "")
      search.set("kelas", String(params.kelas));
    search.set("page", String(page));
    search.set("limit", String(limit));
    return search;
  },
  // SATU halaman hasil (page 1-based) beserta total dari server — dipakai
  // halaman Daftar Penerima Manfaat agar tiap pindah halaman hanya ada satu
  // request kecil, bukan seluruh 2357 baris sekaligus.
  beneficiariesPage: (params: {
    q?: string;
    status?: string;
    institution_id?: string | number;
    kategori?: string;
    jenis_kelamin?: string;
    kelas?: string | number;
    page?: number;
    limit?: number;
  } = {}) =>
    api.get<Paginated<Beneficiary>>(
      `/beneficiaries?${api.buildBeneficiariesParams(params, params.page ?? 1, params.limit ?? 10).toString()}`,
    ),
  // Memuat SELURUH baris yang cocok dengan filter/pencarian server-side
  // (limit server maksimal 100/halaman). Dipakai HANYA untuk cetak PDF —
  // aksi yang dipicu pengguna dan jarang — dan dimuat dalam batch maksimal
  // 4 request bersamaan agar tidak membebani pooler database.
  beneficiariesList: async (params: {
    q?: string;
    status?: string;
    institution_id?: string | number;
    kategori?: string;
    jenis_kelamin?: string;
    kelas?: string | number;
  } = {}): Promise<Beneficiary[]> => {
    const buildPath = (page: number) =>
      `/beneficiaries?${api.buildBeneficiariesParams(params, page, 100).toString()}`;
    const first = await api.get<Paginated<Beneficiary>>(buildPath(1));
    const all = [...first.data];
    const totalPages = Math.ceil((first.total || 0) / 100);
    const BATCH_SIZE = 4;
    for (let start = 2; start <= totalPages; start += BATCH_SIZE) {
      const batch = await Promise.all(
        Array.from(
          { length: Math.min(BATCH_SIZE, totalPages - start + 1) },
          (_, index) =>
            api.get<Paginated<Beneficiary>>(buildPath(start + index)),
        ),
      );
      for (const page of batch) all.push(...page.data);
    }
    return all;
  },
  createBeneficiary: (
    body: Partial<Beneficiary> & {
      alasan?: string;
      input_mode?: "individu" | "agregat";
      jumlah?: number;
    },
  ) => api.post<Beneficiary | { ok: boolean; created: number }>("/beneficiaries", body),
  updateBeneficiary: (id: number, body: Partial<Beneficiary> & { alasan?: string }) =>
    api.put<Beneficiary>(`/beneficiaries/${id}`, body),
  // Hapus = PINDAH KE SAMPAH (bukan hapus permanen): baris tetap
  // tersimpan dan bisa dipulihkan dari halaman Sampah.
  deleteBeneficiary: (id: number, alasan?: string) =>
    api.delete<{ ok: boolean }>(
      `/beneficiaries/${id}${alasan ? `?alasan=${encodeURIComponent(alasan)}` : ""}`,
    ),
  // Isi Sampah: penerima yang dihapus beserta alasan dan tanggalnya.
  trashBeneficiaries: (params: { q?: string; page?: number; limit?: number } = {}) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    search.set("page", String(params.page ?? 1));
    search.set("limit", String(params.limit ?? 10));
    return api.get<Paginated<Beneficiary>>(
      `/beneficiaries/trash?${search.toString()}`,
    );
  },
  restoreBeneficiary: (id: number, alasan?: string) =>
    api.post<Beneficiary>(`/beneficiaries/${id}/restore`, { alasan }),

  institutions: () => api.get<{ data: Institution[] }>("/institutions"),
  createInstitution: (body: Partial<Institution>) =>
    api.post<Institution>("/institutions", body),
  updateInstitution: (id: number, body: Partial<Institution>) =>
    api.put<Institution>(`/institutions/${id}`, body),
  deleteInstitution: (id: number) =>
    api.delete<{ ok: boolean }>(`/institutions/${id}`),

  categories: () => api.get<{ data: Category[] }>("/categories"),
  createCategory: (body: Partial<Category>) =>
    api.post<Category>("/categories", body),
  updateCategory: (id: number, body: Partial<Category>) =>
    api.put<Category>(`/categories/${id}`, body),
  deleteCategory: (id: number) =>
    api.delete<{ ok: boolean }>(`/categories/${id}`),

  dailyReports: () =>
    api.get<Paginated<DailyReport>>("/daily-reports?limit=100"),
  dailyReportDetail: (id: number) =>
    api.get<{ report: DailyReport; details: DailyReportDetail[] }>(
      `/daily-reports/${id}`,
    ),
  saveDailyReport: (body: { tanggal?: string; sumber?: string; catatan?: string }) =>
    api.post<{ report: DailyReport; total: number }>("/daily-reports/save", body),
  updateDailyReportDetail: (
    tanggal: string,
    institutionId: number,
    body: Partial<Record<DailyReportDetailKey, number>>,
  ) =>
    api.put<{ report: DailyReport; detail: DailyReportDetail; total: number }>(
      `/daily-reports/${tanggal}/details/${institutionId}`,
      body,
    ),
  // Ubah rincian lembaga terhadap DATA LIVE (tanggal hari ini): jumlah
  // naik menambah baris agregat, jumlah turun menonaktifkan baris agregat
  // terbaru. Arsip hari ini dan sesudahnya ikut diperbarui; arsip lama
  // tidak disentuh. Dipakai dialog arsip saat tanggalnya hari ini, karena
  // angka live dihitung dari baris penerima aktif (bukan snapshot beku).
  updateLiveInstitutionDetail: (
    institutionId: number,
    body: Partial<Record<DailyReportDetailKey, number>>,
  ) =>
    api.put<{
      ok: boolean;
      total: number;
      detail: DailyReportDetail;
      updated: { tanggal: string; total: number }[];
    }>(`/institutions/${institutionId}/live-detail`, body),
  // Hitung ulang rincian satu lembaga pada laporan tanggal tertentu dari
  // baris penerima AKTIF saat ini — dipakai setelah perubahan status dari
  // dialog arsip, supaya total arsip tanggal itu ikut berubah.
  refreshDailyReportDetail: (tanggal: string, institutionId: number) =>
    api.post<{
      report: DailyReport;
      detail: DailyReportDetail;
      total: number;
      institution: SnapshotInstitution;
      updated: { tanggal: string; total: number }[];
    }>(`/daily-reports/${tanggal}/institutions/${institutionId}/refresh`, {}),
  // Propagasi perubahan LIVE ke arsip mulai tanggal berlaku (default hari
  // ini): dipakai halaman Daftar Penerima Manfaat dan impor setelah
  // tambah/ubah/nonaktifkan/pindah-ke-Sampah/pulihkan, supaya arsip hari
  // ini dan sesudahnya ikut berubah. Arsip sebelum tanggal itu tidak
  // disentuh.
  refreshLiveArchives: (institutionIds: number[], tanggal?: string) =>
    api.post<{ ok: boolean; fromTanggal: string; updated: { institution_id: number; tanggal: string; total: number }[] }>(
      "/daily-reports/refresh-live",
      { institution_ids: institutionIds, tanggal },
    ),
  dataPenerimaManfaat: (params: { tanggal?: string; bulan?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.tanggal) search.set("tanggal", params.tanggal);
    if (params.bulan) search.set("bulan", params.bulan);
    return api.get<DataPenerimaManfaatData>(
      `/data-penerima-manfaat?${search.toString()}`,
    );
  },

  gis: () => api.get<GisData>("/gis"),
  auditLogs: () => api.get<{ data: AuditLog[] }>("/audit-logs"),

  serviceSchedules: (status?: string) =>
    api.get<{ data: ServiceSchedule[] }>(
      `/service-schedules${status ? `?status=${status}` : ""}`,
    ),
  serviceScheduleOptions: () =>
    api.get<ServiceScheduleOptions>("/service-schedules/options"),
  createServiceSchedule: (body: Partial<ServiceSchedule>) =>
    api.post<ServiceSchedule>("/service-schedules", body),
  updateServiceSchedule: (id: number, body: Partial<ServiceSchedule>) =>
    api.put<ServiceSchedule>(`/service-schedules/${id}`, body),
  deleteServiceSchedule: (id: number) =>
    api.delete<{ ok: boolean }>(`/service-schedules/${id}`),
  applyServiceSchedule: (id: number) =>
    api.post<{ ok: boolean; affected: number }>(
      `/service-schedules/${id}/apply`,
      {},
    ),
  restoreServiceSchedule: (id: number) =>
    api.post<{ ok: boolean; restored: number }>(
      `/service-schedules/${id}/restore`,
      {},
    ),

  laporanMingguan: (minggu?: string) =>
    api.get<WeeklyReport>(`/laporan-mingguan${minggu ? `?minggu=${minggu}` : ""}`),
  beneficiaryHistory: (params: Record<string, string | number | undefined> = {}) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") search.set(key, String(value));
    });
    return api.get<Paginated<BeneficiaryHistoryRow>>(
      `/beneficiary-history?${search.toString()}`,
    );
  },

  roles: () => api.get<{ data: RoleOption[] }>("/roles"),
  users: () => api.get<{ data: SppgUserRow[] }>("/users"),
  createUser: (body: {
    name: string;
    email: string;
    password: string;
    roles: string[];
  }) => api.post<SppgUserRow>("/users", body),
  updateUser: (
    id: number,
    body: { name: string; email: string; password?: string; roles: string[] },
  ) => api.put<SppgUserRow>(`/users/${id}`, body),
  deleteUser: (id: number) => api.delete<{ ok: boolean }>(`/users/${id}`),

  sppgProfile: () => api.get<{ data: SppgProfileData }>("/sppg-profile"),
  updateSppgProfile: (body: Partial<SppgProfileData>) =>
    api.put<SppgProfileData>("/sppg-profile", body),

  importBeneficiaries: (body: { csv: string; filename?: string }) =>
    api.post<ImportResult>("/import/beneficiaries", body),
  importInstitutions: (body: { csv: string; filename?: string }) =>
    api.post<ImportResult>("/import/institutions", body),
  manualBook: () => api.get<ManualBookData>("/manual-book"),
};
