import { api, getToken, setStoredUser, setToken } from "@/api";
import { AlertBanner } from "@/components/sppg/common";
import { PageMeta } from "@/components/shared/page-meta";
import ThemeToggleButton from "@/components/shared/header/theme-toggler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useNavigate } from "react-router";
import { type FormEvent, useEffect, useState } from "react";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice] = useState(() => {
    try {
      return sessionStorage.getItem("sppg_flash");
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.removeItem("sppg_flash");
    } catch {
      // abaikan bila sessionStorage tidak tersedia
    }
    if (getToken()) navigate("/admin", { replace: true });
  }, [navigate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await api.login(email, password);
      setToken(result.token);
      setStoredUser(result.user);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-950">
      <PageMeta title="Masuk — SPPG Samarang" description="Masuk ke area admin SPPG" />

      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-brand-600 p-12 text-white lg:flex">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-white/10" />
        <div className="absolute -bottom-32 -left-20 size-96 rounded-full bg-black/10" />
        <div className="relative">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-white/15 text-lg font-bold">
            S
          </div>
          <h1 className="mt-10 text-4xl font-semibold leading-tight">
            Sistem Informasi Penerima Manfaat SPPG Samarang
          </h1>
          <p className="mt-5 max-w-md text-white/80">
            Kelola data penerima, lembaga, kategori, laporan harian, dan sebaran
            geografis dalam satu aplikasi.
          </p>
        </div>
        <p className="relative text-sm text-white/70">
          Dashboard publik tersedia tanpa login.
        </p>
      </div>

      <div className="flex w-full items-center justify-center px-5 py-10 lg:w-1/2">
        <div className="absolute top-5 right-5">
          <ThemeToggleButton />
        </div>

        <div className="w-full max-w-md">
          <Link
            to="/"
            className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
          >
            ← Kembali ke dashboard publik
          </Link>

          <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-8 shadow-theme-lg dark:border-gray-800 dark:bg-white/3">
            <h2 className="text-2xl font-semibold text-gray-800 dark:text-white/90">
              Masuk ke area admin
            </h2>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Gunakan akun yang sudah terdaftar di sistem.
            </p>

            <div className="mt-6">
              <AlertBanner message={notice} variant="info" />
              <AlertBanner message={error} />
            </div>

            <form onSubmit={handleSubmit} className="mt-2 space-y-5">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Email
                </span>
                <Input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  placeholder="admin@sppg.test"
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Password
                </span>
                <Input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  placeholder="••••••••"
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Memeriksa..." : "Masuk"}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
