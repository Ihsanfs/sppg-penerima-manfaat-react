import { api, getStoredUser } from "@/api";
import {
  AlertBanner,
  FormField,
  LoadingState,
  PageHeading,
} from "@/components/sppg/common";
import { ErrorModal } from "@/components/sppg/error-modal";
import { toErrorMessage } from "@/utils/error-message";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import FormModal from "@/components/sppg/form-modal";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PencilIcon, PlusIcon, TrashBinIcon } from "@/icons";
import type { RoleOption, SppgUserRow } from "@/pages/sppg/types";
import { useEffect, useState } from "react";

const helper = createSppgColumnHelper<SppgUserRow>();

type FormState = {
  name: string;
  email: string;
  password: string;
  roles: string[];
};

const emptyForm: FormState = {
  name: "",
  email: "",
  password: "",
  roles: ["petugas"],
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function Users() {
  const [rows, setRows] = useState<SppgUserRow[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Asal error: hanya error muat yang bisa "Coba Lagi" dari modal;
  // error hapus/simpan tanpa retry karena aksi bisa diulang dari halaman/form.
  const [errorSource, setErrorSource] = useState<
    "load" | "delete" | "save" | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const currentUser = getStoredUser();

  const load = async () => {
    setLoading(true);
    setError(null);
    setErrorSource(null);
    try {
      const [userData, roleData] = await Promise.all([
        api.users(),
        api.roles(),
      ]);
      setRows(userData.data);
      setRoles(roleData.data);
    } catch (err) {
      setErrorSource("load");
      setError(toErrorMessage(err, "Gagal memuat data."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setNotice(null);
    setFormOpen(true);
  };

  const openEdit = (row: SppgUserRow) => {
    setEditingId(row.id);
    setForm({
      name: row.name ?? "",
      email: row.email ?? "",
      password: "",
      roles: Array.isArray(row.roles) ? row.roles : [],
    });
    setNotice(null);
    setFormOpen(true);
  };

  const remove = async (row: SppgUserRow) => {
    if (!window.confirm(`Hapus pengguna "${row.name}"?`)) return;
    setError(null);
    setErrorSource(null);
    try {
      await api.deleteUser(row.id);
      setNotice(`Pengguna "${row.name}" dihapus.`);
      await load();
    } catch (err) {
      setErrorSource("delete");
      setError(toErrorMessage(err, "Gagal menghapus pengguna."));
    }
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    setErrorSource(null);
    try {
      if (editingId) {
        await api.updateUser(editingId, {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password || undefined,
          roles: form.roles,
        });
        setNotice("Data pengguna diperbarui.");
      } else {
        await api.createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          roles: form.roles,
        });
        setNotice("Pengguna baru ditambahkan.");
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setErrorSource("save");
      setError(toErrorMessage(err, "Gagal menyimpan pengguna."));
    } finally {
      setSaving(false);
    }
  };

  const toggleRole = (name: string) => {
    setForm((prev) => ({
      ...prev,
      roles: prev.roles.includes(name)
        ? prev.roles.filter((role) => role !== name)
        : [...prev.roles, name],
    }));
  };

  const columns = helper.columns([
    helper.accessor("name", {
      id: "name",
      header: "Nama",
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("email", {
      id: "email",
      header: "Email",
      cell: (info) => info.getValue(),
    }),
    helper.accessor("roles", {
      id: "roles",
      header: "Peran",
      cell: (info) => {
        const value = info.getValue();
        const list = Array.isArray(value) ? value : [];
        if (list.length === 0)
          return <span className="text-gray-400">-</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {list.map((role) => (
              <Badge
                key={role}
                size="sm"
                variant="light"
                color={role === "admin" ? "primary" : "gray"}
              >
                {role}
              </Badge>
            ))}
          </div>
        );
      },
    }),
    helper.accessor("created_at", {
      id: "created_at",
      header: "Dibuat",
      cell: (info) => formatDate(info.getValue()),
    }),
    helper.display({
      id: "actions",
      header: "Aksi",
      cell: (info) => (
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Ubah"
            onClick={() => openEdit(info.row.original)}
          >
            <PencilIcon className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Hapus"
            disabled={info.row.original.id === currentUser?.id}
            onClick={() => void remove(info.row.original)}
          >
            <TrashBinIcon className="size-4 text-red-500" />
          </Button>
        </div>
      ),
    }),
  ]);

  return (
    <div>
      <PageMeta
        title="Pengguna — SPPG Samarang"
        description="Kelola akun pengguna dan peran akses"
      />
      <PageHeading
        title="Pengguna"
        description={`${rows.length} akun terdaftar.`}
        action={
          <Button onClick={openCreate}>
            <PlusIcon className="size-4" />
            Tambah Pengguna
          </Button>
        }
      />

      <ErrorModal
        open={error !== null}
        message={error ?? ""}
        onClose={() => {
          setError(null);
          setErrorSource(null);
        }}
        onRetry={errorSource === "load" ? () => void load() : undefined}
      />
      <AlertBanner message={notice} variant="success" />
      {loading && rows.length === 0 && <LoadingState />}

      {!(loading && rows.length === 0) && (
        <DataTable
          data={rows}
          columns={columns}
          title="Daftar Pengguna"
          description="Akun yang dapat mengakses area admin."
          searchPlaceholder="Cari nama atau email..."
          pageSize={10}
        />
      )}

      <FormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Ubah Pengguna" : "Tambah Pengguna"}
        description="Atur identitas, kata sandi, dan peran akses."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <FormField label="Nama">
            <Input
              required
              value={form.name}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }
            />
          </FormField>
          <FormField label="Email">
            <Input
              required
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, email: event.target.value }))
              }
            />
          </FormField>
          <FormField
            label={
              editingId
                ? "Kata sandi baru (kosongkan bila tidak diubah)"
                : "Kata sandi"
            }
          >
            <Input
              type="password"
              required={!editingId}
              value={form.password}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, password: event.target.value }))
              }
              placeholder="Minimal 6 karakter"
            />
          </FormField>
          <FormField label="Peran">
            <div className="flex flex-wrap gap-3">
              {roles.length === 0 && (
                <span className="text-sm text-gray-500">Memuat peran...</span>
              )}
              {roles.map((role) => (
                <label
                  key={role.id}
                  className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm dark:border-gray-700"
                >
                  <input
                    type="checkbox"
                    className="size-4 rounded border-gray-300 text-brand-500"
                    checked={form.roles.includes(role.name)}
                    onChange={() => toggleRole(role.name)}
                  />
                  <span className="text-gray-700 capitalize dark:text-gray-300">
                    {role.name}
                  </span>
                </label>
              ))}
            </div>
          </FormField>
        </div>
      </FormModal>
    </div>
  );
}
