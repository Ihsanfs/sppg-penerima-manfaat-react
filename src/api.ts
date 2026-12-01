import type {
  AdminDashboardData,
  AuditLog,
  Beneficiary,
  Category,
  DailyReport,
  DailyReportDetail,
  GisData,
  Institution,
  OptionsData,
  Paginated,
  PublicDashboardData,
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
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`/api${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (response.status === 401 && path !== "/auth/login") {
    clearToken();
    if (window.location.pathname.startsWith("/admin")) {
      window.location.href = "/login";
    }
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message =
      typeof data.message === "string"
        ? data.message
        : `Permintaan gagal (${response.status})`;
    throw new Error(message);
  }
  return data as T;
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
  createBeneficiary: (body: Partial<Beneficiary>) =>
    api.post<Beneficiary>("/beneficiaries", body),
  updateBeneficiary: (id: number, body: Partial<Beneficiary>) =>
    api.put<Beneficiary>(`/beneficiaries/${id}`, body),
  deleteBeneficiary: (id: number) =>
    api.delete<{ ok: boolean }>(`/beneficiaries/${id}`),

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

  gis: () => api.get<GisData>("/gis"),
  auditLogs: () => api.get<{ data: AuditLog[] }>("/audit-logs"),
};
