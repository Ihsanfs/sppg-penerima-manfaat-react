import { api } from "@/api";
import {
  AlertBanner,
  FormField,
  LoadingState,
  PageHeading,
} from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import { PageMeta } from "@/components/shared/page-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FloppyDiscIcon } from "@/icons";
import type { SppgProfileData } from "@/pages/sppg/types";
import { useCallback, useEffect, useState } from "react";

type FormState = {
  nama: string;
  kepala_sppg: string;
  telepon: string;
  email: string;
  alamat: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  latitude: string;
  longitude: string;
  logo: string;
};

const emptyForm: FormState = {
  nama: "",
  kepala_sppg: "",
  telepon: "",
  email: "",
  alamat: "",
  kecamatan: "",
  kabupaten: "",
  provinsi: "",
  latitude: "",
  longitude: "",
  logo: "",
};

function toForm(row: SppgProfileData): FormState {
  return {
    nama: row.nama ?? "",
    kepala_sppg: row.kepala_sppg ?? "",
    telepon: row.telepon ?? "",
    email: row.email ?? "",
    alamat: row.alamat ?? "",
    kecamatan: row.kecamatan ?? "",
    kabupaten: row.kabupaten ?? "",
    provinsi: row.provinsi ?? "",
    latitude: row.latitude === null ? "" : String(row.latitude),
    longitude: row.longitude === null ? "" : String(row.longitude),
    logo: row.logo ?? "",
  };
}

function toPayload(form: FormState): Partial<SppgProfileData> {
  return {
    nama: form.nama.trim(),
    kepala_sppg: form.kepala_sppg.trim() || null,
    telepon: form.telepon.trim() || null,
    email: form.email.trim() || null,
    alamat: form.alamat.trim() || null,
    kecamatan: form.kecamatan.trim() || null,
    kabupaten: form.kabupaten.trim() || null,
    provinsi: form.provinsi.trim() || null,
    latitude: form.latitude === "" ? null : Number(form.latitude),
    longitude: form.longitude === "" ? null : Number(form.longitude),
    logo: form.logo.trim() || null,
  };
}

export default function SppgProfile() {
  const [profile, setProfile] = useState<SppgProfileData | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Asal error: hanya error muat yang bisa "Coba Lagi" dari modal;
  // error simpan tanpa retry karena form tetap terbuka dan pengguna
  // bisa menekan Simpan lagi.
  const [errorSource, setErrorSource] = useState<"load" | "save" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorSource(null);
    api
      .sppgProfile()
      .then((result) => {
        setProfile(result.data);
        setForm(toForm(result.data));
      })
      .catch((err: unknown) => {
        setErrorSource("load");
        setError(toErrorMessage(err, "Gagal memuat profil."));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    setErrorSource(null);
    setNotice(null);
    try {
      const updated = await api.updateSppgProfile(toPayload(form));
      setProfile(updated);
      setForm(toForm(updated));
      setNotice("Profil SPPG berhasil disimpan.");
    } catch (err) {
      setErrorSource("save");
      setError(toErrorMessage(err, "Gagal menyimpan profil."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageMeta
        title="Profil SPPG — SPPG Samarang"
        description="Identitas dan koordinat pusat SPPG"
      />
      <PageHeading
        title="Profil SPPG"
        description="Identitas lembaga dan koordinat pusat yang dipakai pada peta distribusi."
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => {
          setError(null);
          setErrorSource(null);
        }}
        onRetry={errorSource === "load" ? () => load() : undefined}
      />
      <AlertBanner message={notice} variant="success" />

      {loading && !profile ? (
        <LoadingState />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nama SPPG" className="sm:col-span-2">
                <Input
                  required
                  value={form.nama}
                  onChange={(event) => setField("nama", event.target.value)}
                />
              </FormField>
              <FormField label="Kepala SPPG">
                <Input
                  value={form.kepala_sppg}
                  onChange={(event) =>
                    setField("kepala_sppg", event.target.value)
                  }
                />
              </FormField>
              <FormField label="Telepon">
                <Input
                  value={form.telepon}
                  onChange={(event) => setField("telepon", event.target.value)}
                  placeholder="08xxxxxxxxxx"
                />
              </FormField>
              <FormField label="Email">
                <Input
                  type="email"
                  value={form.email}
                  onChange={(event) => setField("email", event.target.value)}
                />
              </FormField>
              <FormField label="Logo (URL)">
                <Input
                  value={form.logo}
                  onChange={(event) => setField("logo", event.target.value)}
                  placeholder="https://..."
                />
              </FormField>
              <FormField label="Alamat" className="sm:col-span-2">
                <Textarea
                  value={form.alamat}
                  onChange={(event) => setField("alamat", event.target.value)}
                />
              </FormField>
              <FormField label="Kecamatan">
                <Input
                  value={form.kecamatan}
                  onChange={(event) => setField("kecamatan", event.target.value)}
                />
              </FormField>
              <FormField label="Kabupaten">
                <Input
                  value={form.kabupaten}
                  onChange={(event) => setField("kabupaten", event.target.value)}
                />
              </FormField>
              <FormField label="Provinsi">
                <Input
                  value={form.provinsi}
                  onChange={(event) => setField("provinsi", event.target.value)}
                />
              </FormField>
              <div className="hidden sm:block" />
              <FormField label="Latitude">
                <Input
                  value={form.latitude}
                  onChange={(event) => setField("latitude", event.target.value)}
                  placeholder="-7.2275"
                />
              </FormField>
              <FormField label="Longitude">
                <Input
                  value={form.longitude}
                  onChange={(event) => setField("longitude", event.target.value)}
                  placeholder="107.8720"
                />
              </FormField>
            </div>

            <div className="mt-5 flex justify-end">
              <Button onClick={() => void submit()} disabled={saving}>
                <FloppyDiscIcon className="size-4" />
                {saving ? "Menyimpan..." : "Simpan Profil"}
              </Button>
            </div>
          </div>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
              <p className="text-[0.68rem] font-bold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                Ringkasan
              </p>
              <h2 className="mt-2 text-lg font-bold text-gray-800 dark:text-white/90">
                {profile?.nama ?? "-"}
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {profile?.kepala_sppg
                  ? `Kepala: ${profile.kepala_sppg}`
                  : "Kepala SPPG belum diisi."}
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 dark:text-gray-400">Telepon</dt>
                  <dd className="text-right font-medium text-gray-800 dark:text-gray-200">
                    {profile?.telepon || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 dark:text-gray-400">Email</dt>
                  <dd className="text-right font-medium text-gray-800 dark:text-gray-200">
                    {profile?.email || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 dark:text-gray-400">Wilayah</dt>
                  <dd className="text-right font-medium text-gray-800 dark:text-gray-200">
                    {[profile?.kecamatan, profile?.kabupaten, profile?.provinsi]
                      .filter(Boolean)
                      .join(", ") || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 dark:text-gray-400">Koordinat</dt>
                  <dd className="text-right font-mono text-xs font-medium text-gray-800 dark:text-gray-200">
                    {profile?.latitude ?? "-"}, {profile?.longitude ?? "-"}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs leading-relaxed text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
              Koordinat latitude dan longitude menjadi titik pusat (hub) pada
              halaman Peta &amp; Distribusi SPPG serta dasar perhitungan jarak
              pengantaran ke setiap lembaga.
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
