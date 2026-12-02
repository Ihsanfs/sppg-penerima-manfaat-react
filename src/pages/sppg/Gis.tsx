import { api } from "@/api";
import { AlertBanner, LoadingState, StatCard } from "@/components/sppg/common";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GisData } from "@/pages/sppg/types";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useRef, useState } from "react";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Boundaries = {
  kecamatan: unknown[];
  kabupaten: unknown[];
  provinsi: unknown[];
};

type MarkerEntry = {
  marker: L.Marker;
  lat: number;
  lng: number;
  data: GisData["institutions"][number];
};

const HUB_STYLE = {
  background: "#059669",
  color: "#fff",
  borderRadius: "50%",
  width: "32px",
  height: "32px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: "bold",
  boxShadow: "0 3px 8px rgba(0,0,0,0.4)",
  border: "2px solid #fff",
  position: "relative" as const,
  zIndex: 2,
};

function hubIcon() {
  return L.divIcon({
    className: "custom-sppg-marker",
    html: `<div style="position:relative;">
      <div style="position:absolute;top:-6px;left:-6px;width:44px;height:44px;border-radius:50%;background:#059669;opacity:0.3;animation:pulse-ring 2s infinite ease-in-out;"></div>
      <div style="${Object.entries(HUB_STYLE)
        .map(([key, value]) => `${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${value}`)
        .join(";")}">SPPG</div>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function institutionIcon(isSekolah: boolean) {
  return L.divIcon({
    className: "custom-inst-marker",
    html: `<div style="background:${isSekolah ? "#2563eb" : "#10b981"};color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:bold;box-shadow:0 2px 6px rgba(0,0,0,0.3);border:2px solid #fff;">${
      isSekolah ? "S" : "P"
    }</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function Gis() {
  const [data, setData] = useState<GisData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);

  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<MarkerEntry[]>([]);
  const animationsRef = useRef<Array<number | L.Marker>>([]);
  const autoStartRef = useRef<number | null>(null);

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

  const stopSimulation = useCallback(() => {
    animationsRef.current.forEach((item) => {
      if (typeof item === "number") {
        cancelAnimationFrame(item);
      } else {
        item.remove();
      }
    });
    animationsRef.current = [];
    setSimulating(false);
  }, []);

  const startSimulation = useCallback(() => {
    const map = mapRef.current;
    const profile = data?.profile as Record<string, unknown> | null;
    if (!map || !profile) return;

    stopSimulation();

    const sppgLat = Number(profile.latitude);
    const sppgLng = Number(profile.longitude);
    if (!Number.isFinite(sppgLat) || !Number.isFinite(sppgLng)) return;

    setSimulating(true);

    markersRef.current.forEach((item, index) => {
      const carIcon = L.divIcon({
        className: "custom-car-marker",
        html: '<div style="background:#f59e0b;color:#fff;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 3px 8px rgba(0,0,0,0.4);border:2px solid #fff;">&#128666;</div>',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const carMarker = L.marker([sppgLat, sppgLng], { icon: carIcon }).addTo(map);
      animationsRef.current.push(carMarker);

      const duration = 3000;
      const startTime = performance.now() + index * 400;

      const animateFrame = (now: number) => {
        if (now < startTime) {
          animationsRef.current.push(requestAnimationFrame(animateFrame));
          return;
        }

        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease =
          progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;

        carMarker.setLatLng([
          sppgLat + (item.lat - sppgLat) * ease,
          sppgLng + (item.lng - sppgLng) * ease,
        ]);

        if (progress < 1) {
          animationsRef.current.push(requestAnimationFrame(animateFrame));
        } else {
          carMarker.setIcon(
            L.divIcon({
              className: "custom-car-done",
              html: '<div style="background:#10b981;color:#fff;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 3px 8px rgba(0,0,0,0.4);border:2px solid #fff;">&#10003;</div>',
              iconSize: [30, 30],
              iconAnchor: [15, 15],
            }),
          );
          carMarker
            .bindPopup(
              `<b>Makanan Bergizi Tiba!</b><br>${esc(item.data.nama)}<br>Jarak: ${item.data.distance ?? "-"} KM`,
            )
            .openPopup();
        }
      };

      animationsRef.current.push(requestAnimationFrame(animateFrame));
    });
  }, [data, stopSimulation]);

  // Build the Leaflet map once data arrives, redraw when data changes.
  useEffect(() => {
    if (!data || !mapElementRef.current) return;

    const profile = data.profile as Record<string, unknown> | null;
    const sppgLat = Number(profile?.latitude ?? -7.2275);
    const sppgLng = Number(profile?.longitude ?? 107.872);
    const sppgName = String(profile?.nama ?? "SPPG Samarang");

    const map = L.map(mapElementRef.current, {
      center: [sppgLat, sppgLng],
      zoom: 13,
      scrollWheelZoom: true,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    const markers: MarkerEntry[] = [];
    const latLngs: Array<[number, number]> = [[sppgLat, sppgLng]];

    fetch("/geo/boundaries.json")
      .then((response) => (response.ok ? response.json() : null))
      .then((boundaries: Boundaries | null) => {
        if (!boundaries || !mapRef.current) return;

        if (boundaries.provinsi?.length) {
          L.polygon(boundaries.provinsi as L.LatLngExpression[], {
            color: "#8b5cf6",
            weight: 2,
            opacity: 0.7,
            fillColor: "#c084fc",
            fillOpacity: 0.04,
            dashArray: "10, 6",
          })
            .addTo(map)
            .bindPopup(
              `<b>Batas Wilayah Provinsi (${esc(String(profile?.provinsi ?? "Jawa Barat"))})</b><br>cahyadsn/wilayah_boundaries`,
            );
        }

        if (boundaries.kabupaten?.length) {
          L.polygon(boundaries.kabupaten as L.LatLngExpression[], {
            color: "#0284c7",
            weight: 3,
            opacity: 0.85,
            fillColor: "#38bdf8",
            fillOpacity: 0.1,
            dashArray: "6, 4",
          })
            .addTo(map)
            .bindPopup(
              `<b>Batas Wilayah Kabupaten (Kabupaten ${esc(String(profile?.kabupaten ?? "Garut"))})</b><br>cahyadsn/wilayah_boundaries`,
            );
        }

        if (boundaries.kecamatan?.length) {
          L.polygon(boundaries.kecamatan as L.LatLngExpression[], {
            color: "#059669",
            weight: 4,
            opacity: 0.95,
            fillColor: "#10b981",
            fillOpacity: 0.22,
          })
            .addTo(map)
            .bindPopup(
              `<b>Batas Wilayah Administrasi Kecamatan (Kecamatan ${esc(String(profile?.kecamatan ?? "Samarang"))})</b><br>Kabupaten ${esc(String(profile?.kabupaten ?? "Garut"))}`,
            );
        }
      })
      .catch(() => undefined);

    L.marker([sppgLat, sppgLng], { icon: hubIcon() })
      .addTo(map)
      .bindPopup(
        `<b>${esc(sppgName)} (Pusat SPPG Hub)</b><br>Koordinat: ${sppgLat}, ${sppgLng}`,
      );

    (data.institutions ?? []).forEach((inst) => {
      const lat = Number(inst.latitude);
      const lng = Number(inst.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      latLngs.push([lat, lng]);
      const isSekolah = inst.tipe === "sekolah";

      const marker = L.marker([lat, lng], {
        icon: institutionIcon(isSekolah),
      }).addTo(map);

      marker.bindPopup(
        `<b>${esc(inst.nama)}</b><br>Tipe: ${esc(inst.tipe)}${inst.jenjang_label ? ` (${esc(inst.jenjang_label)})` : ""}<br>Jarak ke SPPG: <b>${inst.distance ?? "-"} KM</b><br>Penerima Aktif: <b>${inst.jumlah} orang</b>`,
      );
      markers.push({ marker, lat, lng, data: inst });

      L.polyline(
        [
          [sppgLat, sppgLng],
          [lat, lng],
        ],
        {
          color: isSekolah ? "#3b82f6" : "#10b981",
          weight: 2.5,
          opacity: 0.65,
          dashArray: "5, 5",
        },
      ).addTo(map);
    });

    markersRef.current = markers;

    if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [50, 50] });
    }

    autoStartRef.current = window.setTimeout(() => {
      startSimulation();
    }, 1500);

    return () => {
      if (autoStartRef.current) window.clearTimeout(autoStartRef.current);
      autoStartRef.current = null;
      stopSimulation();
      map.remove();
      mapRef.current = null;
      markersRef.current = [];
    };
  }, [data, startSimulation, stopSimulation]);

  const cetakPdf = () => {
    if (!data) return;
    const profile = data.profile as Record<string, unknown> | null;
    const nama = String(profile?.nama ?? "SPPG Samarang");
    const alamat = String(profile?.alamat ?? "Samarang, Garut");
    const latitude = profile?.latitude ?? "-";
    const longitude = profile?.longitude ?? "-";
    const dicetak = new Date().toLocaleString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const rows = (data.institutions ?? [])
      .map(
        (inst, index) => `
        <tr>
          <td>${index + 1}</td>
          <td><strong>${esc(inst.nama)}</strong>${
            inst.jenjang_label
              ? `<br><span style="color:#6b7280;font-size:7pt;">${esc(inst.jenjang_label)}</span>`
              : ""
          }</td>
          <td style="text-transform:capitalize;">${esc(inst.tipe)}</td>
          <td>${
            inst.latitude !== null && inst.longitude !== null
              ? `${inst.latitude}, ${inst.longitude}`
              : "-"
          }</td>
          <td class="right"><strong>${inst.distance !== null ? `${inst.distance} KM` : "-"}</strong></td>
          <td class="right"><strong>${inst.jumlah}</strong></td>
        </tr>`,
      )
      .join("");

    const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><title>Peta & Distribusi SPPG - ${esc(nama)}</title>
<style>
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; }
body { font-family: "DejaVu Sans", Arial, sans-serif; font-size: 8.5pt; line-height: 1.4; color: #1f2937; margin: 0; }
.head { border-bottom: 2pt solid #059669; padding-bottom: 6pt; margin-bottom: 10pt; }
.org { font-size: 13pt; font-weight: bold; color: #065f46; }
.addr { font-size: 7.6pt; color: #6b7280; margin-top: 2pt; }
.doc-title { font-size: 12pt; font-weight: bold; color: #111827; margin: 0 0 3pt; }
.doc-meta { font-size: 8.2pt; color: #4b5563; margin-bottom: 10pt; }
h2 { font-size: 9.5pt; color: #065f46; margin: 10pt 0 5pt; }
table.data { width: 100%; border-collapse: collapse; margin-bottom: 10pt; }
table.data th { background: #ecfdf5; color: #065f46; border: 0.6pt solid #a7f3d0; padding: 4pt; text-align: left; font-size: 7.8pt; font-weight: bold; }
table.data th.right { text-align: right; }
table.data td { border: 0.6pt solid #e5e7eb; padding: 4pt; font-size: 8pt; vertical-align: middle; }
table.data td.right { text-align: right; }
table.data tbody tr:nth-child(even) td { background: #f9fafb; }
.stats { width: 100%; border-collapse: collapse; margin-bottom: 10pt; }
.stats td { border: 0.6pt solid #e5e7eb; padding: 6pt; width: 25%; background: #f9fafb; }
.stats .label { font-size: 7pt; color: #6b7280; font-weight: bold; text-transform: uppercase; }
.stats .value { font-size: 11pt; font-weight: bold; color: #111827; margin-top: 2pt; }
.footer { margin-top: 15pt; border-top: 0.6pt solid #d1d5db; padding-top: 5pt; font-size: 7pt; color: #9ca3af; }
.footer .right { float: right; }
</style></head><body>
<div class="head">
  <div class="org">${esc(nama)}</div>
  <div class="addr">Pusat SPPG: ${esc(alamat)} (Lat: ${esc(latitude)}, Lng: ${esc(longitude)})</div>
</div>
<div class="doc-title">Laporan Peta &amp; Jalur Distribusi Pengantaran SPPG</div>
<div class="doc-meta">Dicetak pada: <strong>${dicetak} WIB</strong></div>
<table class="stats"><tr>
  <td><div class="label">Total Lembaga</div><div class="value">${data.stats.totalInstitutions}</div></td>
  <td><div class="label">Total Penerima</div><div class="value">${data.stats.totalBeneficiaries}</div></td>
  <td><div class="label">Jarak Terjauh</div><div class="value">${data.stats.maxDistance} KM</div></td>
  <td><div class="label">Rata-rata Jarak</div><div class="value">${data.stats.avgDistance} KM</div></td>
</tr></table>
<h2>Daftar Jarak &amp; Rute Cabang Pengantaran</h2>
<table class="data"><thead><tr>
  <th style="width:7mm">No</th><th style="width:48mm">Nama Lembaga</th><th style="width:18mm">Tipe</th>
  <th style="width:35mm">Koordinat</th><th class="right" style="width:22mm">Jarak (KM)</th><th class="right" style="width:25mm">Penerima Aktif</th>
</tr></thead><tbody>${rows}</tbody></table>
<div class="footer">Dokumen resmi jalur distribusi pengantaran SPPG.<span class="right">${esc(nama)}</span></div>
</body></html>`;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  const profile = data?.profile as Record<string, unknown> | null;

  return (
    <div>
      <PageMeta
        title="Peta & Distribusi SPPG"
        description="Peta cabang, rute dan jarak pengantaran SPPG Samarang"
      />

      <style>{`@keyframes pulse-ring { 0% { transform: scale(0.95); opacity: 0.8; } 50% { transform: scale(1.3); opacity: 0.4; } 100% { transform: scale(0.95); opacity: 0.8; } }`}</style>

      <AlertBanner message={error} />
      {!data && !error && <LoadingState />}

      {data && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-gray-800 dark:text-white/90">
                {String(profile?.nama ?? "SPPG Samarang")} — Pusat Distribusi (Hub)
              </h1>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Koordinat Pusat SPPG:{" "}
                <strong>
                  {String(profile?.latitude ?? "-7.2275")},{" "}
                  {String(profile?.longitude ?? "107.8720")}
                </strong>{" "}
                · {String(profile?.alamat ?? "Kecamatan Samarang, Garut")}
              </p>
            </div>
            <Button variant="outline" onClick={cetakPdf}>
              Cetak PDF Distribusi
            </Button>
          </div>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Lembaga Tujuan"
              value={`${data.stats.totalInstitutions} Lembaga`}
              accent="brand"
            />
            <StatCard
              label="Total Penerima Manfaat"
              value={`${data.stats.totalBeneficiaries} Orang`}
              accent="blue"
            />
            <StatCard
              label="Jarak Distribusi Terjauh"
              value={`${data.stats.maxDistance} KM`}
              accent="amber"
            />
            <StatCard
              label="Rata-rata Jarak Pengantaran"
              value={`${data.stats.avgDistance} KM`}
              accent="green"
            />
          </section>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-4 dark:border-gray-800">
              <div>
                <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  Peta Cabang &amp; Rute Pengantaran (GIS Central Hub)
                </h2>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Titik hijau (Rumah) = Pusat SPPG · Titik biru/hijau = Sekolah
                  &amp; Posyandu
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!simulating ? (
                  <Button size="sm" onClick={startSimulation}>
                    Mulai Simulasi Pengantaran
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={stopSimulation}>
                    Reset Simulasi
                  </Button>
                )}
              </div>
            </div>
            <div className="p-4">
              <div
                ref={mapElementRef}
                className="z-0 h-[500px] w-full rounded-xl"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-4 dark:border-gray-800">
              <h2 className="text-sm font-bold text-gray-800 dark:text-white/90">
                Daftar Rute &amp; Jarak Pengantaran per Lembaga
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Urutan berdasarkan kedekatan jarak dari pusat SPPG
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-600 dark:border-gray-800 dark:bg-white/5 dark:text-gray-300">
                    <th className="px-3 py-2">No</th>
                    <th className="px-3 py-2">Nama Lembaga / Posyandu</th>
                    <th className="px-3 py-2">Tipe</th>
                    <th className="px-3 py-2">Alamat</th>
                    <th className="px-3 py-2">Koordinat (Lat, Lng)</th>
                    <th className="px-3 py-2 text-right">Jarak (KM)</th>
                    <th className="px-3 py-2 text-right">Penerima Aktif</th>
                  </tr>
                </thead>
                <tbody>
                  {data.institutions.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-6 text-center text-gray-500 dark:text-gray-400"
                      >
                        Belum ada data lembaga aktif.
                      </td>
                    </tr>
                  )}
                  {data.institutions.map((inst, index) => (
                    <tr
                      key={inst.id}
                      className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                    >
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">
                        {index + 1}
                      </td>
                      <td className="px-3 py-2">
                        <strong className="text-gray-800 dark:text-white/90">
                          {inst.nama}
                        </strong>
                        {inst.jenjang_label && (
                          <Badge
                            size="sm"
                            variant="light"
                            color="info"
                            className="ml-1.5"
                          >
                            {inst.jenjang_label}
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          size="sm"
                          variant="light"
                          color={inst.tipe === "sekolah" ? "primary" : "success"}
                        >
                          {inst.tipe.charAt(0).toUpperCase() + inst.tipe.slice(1)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">
                        {inst.alamat || "-"}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-gray-600 dark:text-gray-300">
                        {inst.latitude !== null && inst.longitude !== null
                          ? `${inst.latitude}, ${inst.longitude}`
                          : "Belum diset"}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-gray-800 dark:text-white/90">
                        {inst.distance !== null ? `${inst.distance} KM` : "-"}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-gray-800 dark:text-white/90">
                        {inst.jumlah} orang
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
