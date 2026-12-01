import { api } from "@/api";
import { AlertBanner, LoadingState, PageHeading, StatCard } from "@/components/sppg/common";
import DataTable, { createSppgColumnHelper } from "@/components/sppg/data-table";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import type { GisData } from "@/pages/sppg/types";
import { useEffect, useState } from "react";

type GisInstitution = GisData["institutions"][number];
const helper = createSppgColumnHelper<GisInstitution>();

export default function Gis() {
  const [data, setData] = useState<GisData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .gis()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const columns = helper.columns([
    helper.accessor("nama", {
      id: "nama",
      header: "Lembaga",
      cell: (info) => (
        <span className="font-medium text-gray-800 dark:text-white/90">
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("tipe", {
      id: "tipe",
      header: "Tipe",
      cell: (info) => (
        <Badge size="sm" variant="light" color="primary">
          {info.getValue()}
        </Badge>
      ),
    }),
    helper.accessor("jumlah", {
      id: "jumlah",
      header: "Penerima",
    }),
    helper.accessor("alamat", {
      id: "alamat",
      header: "Alamat",
      cell: (info) => info.getValue() || "-",
    }),
    helper.accessor("latitude", {
      id: "latitude",
      header: "Latitude",
      cell: (info) => info.getValue() ?? "-",
    }),
    helper.accessor("longitude", {
      id: "longitude",
      header: "Longitude",
      cell: (info) => info.getValue() ?? "-",
    }),
    helper.display({
      id: "link",
      header: "Peta",
      cell: (info) => {
        const lat = Number(info.row.original.latitude);
        const lon = Number(info.row.original.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "-";
        return (
          <a
            className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`}
            target="_blank"
            rel="noreferrer"
          >
            Buka
          </a>
        );
      },
    }),
  ]);

  const points = (data?.institutions ?? []).flatMap((item) => {
    const lat = Number(item.latitude);
    const lon = Number(item.longitude);
    return Number.isFinite(lat) && Number.isFinite(lon) ? [{ lat, lon }] : [];
  });

  const center = points.length
    ? {
        lat: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
        lon: points.reduce((sum, point) => sum + point.lon, 0) / points.length,
      }
    : { lat: -7.19, lon: 107.88 };

  const lats = points.map((point) => point.lat);
  const lons = points.map((point) => point.lon);
  const bbox =
    points.length > 0
      ? [
          Math.min(...lons) - 0.02,
          Math.min(...lats) - 0.02,
          Math.max(...lons) + 0.02,
          Math.max(...lats) + 0.02,
        ].join(",")
      : "107.86,-7.21,107.90,-7.17";

  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${center.lat},${center.lon}`;

  return (
    <div>
      <PageMeta
        title="GIS Lembaga — SPPG Samarang"
        description="Sebaran geografis lembaga penerima manfaat"
      />
      <PageHeading
        title="GIS Lembaga"
        description="Lokasi sekolah dan posyandu yang menjadi mitra SPPG."
      />

      <AlertBanner message={error} />
      {!data && !error && <LoadingState />}

      {data && (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Lembaga berkoordinat" value={points.length} />
            <StatCard
              label="Sekolah"
              value={data.institutions.filter((item) => item.tipe === "sekolah").length}
              accent="blue"
            />
            <StatCard
              label="Posyandu"
              value={data.institutions.filter((item) => item.tipe === "posyandu").length}
              accent="green"
            />
          </section>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
            <iframe
              title="Peta sebaran lembaga"
              src={mapSrc}
              className="h-[28rem] w-full border-0"
              loading="lazy"
            />
          </div>

          <DataTable
            data={data.institutions}
            columns={columns}
            title="Koordinat Lembaga"
            description="Koordinat digunakan untuk menampilkan titik pada peta."
            searchPlaceholder="Cari lembaga atau alamat..."
            pageSize={10}
          />
        </div>
      )}
    </div>
  );
}
