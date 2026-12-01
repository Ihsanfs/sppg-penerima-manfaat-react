import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/shared/page-meta";
import { Link } from "react-router";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-50 px-5 text-center dark:bg-gray-950">
      <PageMeta title="Halaman tidak ditemukan — SPPG Samarang" description="404" />
      <p className="text-6xl font-semibold text-brand-500">404</p>
      <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">
        Halaman tidak ditemukan
      </h1>
      <div className="flex gap-3">
        <Button variant="outline" nativeButton={false} render={<Link to="/" />}>
          Dashboard publik
        </Button>
        <Button nativeButton={false} render={<Link to="/admin" />}>Area admin</Button>
      </div>
    </div>
  );
}
