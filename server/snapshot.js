// Logika snapshot penerima manfaat — port dari DailyReportService.php
// Supaya angka di aplikasi React identik dengan aplikasi Laravel.
import { many, one } from './db.js';

export const DETAIL_KEYS = [
  'tk_paud', 'kelas_1', 'kelas_2', 'kelas_3', 'kelas_4', 'kelas_5', 'kelas_6',
  'smk', 'guru', 'balita', 'bumil', 'busui', 'kader',
];

export const LEGACY_TO_GRUP = {
  tk_paud: 'tk_paud',
  kelas_1: 'sd_1_3', kelas_2: 'sd_1_3', kelas_3: 'sd_1_3',
  kelas_4: 'sd_4_6', kelas_5: 'sd_4_6', kelas_6: 'sd_4_6',
  smk: 'smk', guru: 'guru', balita: 'balita', bumil: 'bumil',
  busui: 'busui', kader: 'kader',
};

export const GRUP_URUTAN = [
  'tk_paud', 'sd_1_3', 'sd_4_6', 'smk', 'guru', 'balita', 'bumil', 'busui', 'kader',
];

export const GRUP_LABELS = {
  tk_paud: 'TK / PAUD',
  sd_1_3: 'Kelas 1-3 SD',
  sd_4_6: 'Kelas 4-6 SD',
  smk: 'SMP / SMK',
  guru: 'Guru',
  balita: 'Balita',
  bumil: 'Ibu Hamil',
  busui: 'Ibu Menyusui',
  kader: 'Kader',
};

export const KATEGORI = {
  tk_paud: 'TK / PAUD',
  sd_1_3: 'Kelas 1-3 SD',
  sd_4_6: 'Kelas 4-6 SD',
  smk: 'SMK',
  guru: 'Guru',
  balita: 'Balita',
  bumil: 'Bumil',
  busui: 'Busui',
  kader: 'Kader',
};

const emptyDetail = () => Object.fromEntries([...DETAIL_KEYS, 'total'].map((k) => [k, 0]));
const emptyTotals = () => Object.fromEntries(Object.keys(KATEGORI).map((k) => [k, 0]));
const emptyKategoriJson = () => Object.fromEntries(GRUP_URUTAN.map((k) => [k, 0]));

function applyCount(detail, kategori, kelas, jumlah, categoryMap) {
  if (kategori === 'tk_paud') {
    detail.tk_paud += jumlah;
    return;
  }
  if (kategori === 'sd' && kelas !== null && kelas >= 1 && kelas <= 6) {
    detail['kelas_' + kelas] += jumlah;
    return;
  }

  const grup = categoryMap.get(kategori)?.grup;
  if (grup === 'smk' && kategori === 'smk' && kelas !== null && kelas >= 1 && kelas <= 3) {
    // Kelas 1-3 SMK dirinci per kelas; kolom smk diturunkan dari ketiganya.
    detail['kelas_' + kelas] += jumlah;
    return;
  }
  const grupKeys = { smk: 'smk', guru: 'guru', balita: 'balita', bumil: 'bumil', busui: 'busui', kader: 'kader' };
  if (grup && grupKeys[grup]) {
    detail[grupKeys[grup]] += jumlah;
    return;
  }
  if (Object.hasOwn(detail, kategori)) {
    detail[kategori] += jumlah;
  }
}

/** Kelas 1-3 milik SMK atau SD (bukan kolom gabungan). */
const SMK_KELAS_KEYS = ['kelas_1', 'kelas_2', 'kelas_3'];

/**
 * Turunkan kolom smk dari Kelas 1-3 untuk baris SMK, ditambah hitungan smk
 * tanpa kelas bila ada (mis. baris kategori SMP yang ikut grup smk).
 * Baris lain tidak berubah: smk mereka sudah berupa angka gabungan (SMP).
 */
function deriveSmk(detail, jenjang) {
  if (jenjang === 'smk') {
    detail.smk = detail.kelas_1 + detail.kelas_2 + detail.kelas_3 + detail.smk;
  }
  return detail;
}

/**
 * Total baris = jumlah bucket daun, tanpa double-count: pada baris SMK,
 * smk sudah mencakup Kelas 1-3, jadi ketiganya tidak dijumlah lagi.
 */
export function detailTotal(detail, jenjang) {
  const sum = DETAIL_KEYS.reduce((acc, k) => acc + Number(detail[k] || 0), 0);
  if (jenjang !== 'smk') return sum;
  return (
    sum -
    (Number(detail.kelas_1 || 0) +
      Number(detail.kelas_2 || 0) +
      Number(detail.kelas_3 || 0))
  );
}

export function addDetailToTotals(totals, detail, jenjang) {
  totals.tk_paud += Number(detail.tk_paud || 0);
  // Kelas 1-6 hanya milik SD; Kelas 1-3 baris SMK masuk ke totals.smk.
  if (jenjang === 'sd') {
    totals.sd_1_3 +=
      Number(detail.kelas_1 || 0) +
      Number(detail.kelas_2 || 0) +
      Number(detail.kelas_3 || 0);
    totals.sd_4_6 +=
      Number(detail.kelas_4 || 0) +
      Number(detail.kelas_5 || 0) +
      Number(detail.kelas_6 || 0);
  }
  for (const k of ['smk', 'guru', 'balita', 'bumil', 'busui', 'kader']) {
    totals[k] += Number(detail[k] || 0);
  }
}

export function addDetailToKategoriJson(kategoriJson, detail, jenjang) {
  for (const [legacy, grup] of Object.entries(LEGACY_TO_GRUP)) {
    if (detail[legacy] === undefined) continue;
    // Kelas 1-3 baris SMK masuk grup smk, bukan sd_1_3.
    if (jenjang === 'smk' && SMK_KELAS_KEYS.includes(legacy)) continue;
    kategoriJson[grup] += Number(detail[legacy]);
  }
}

export function kategoriJsonFromDetail(rincian, jenjang) {
  const json = emptyKategoriJson();
  for (const [legacy, grup] of Object.entries(LEGACY_TO_GRUP)) {
    if (rincian[legacy] === undefined) continue;
    // Kelas 1-3 baris SMK masuk grup smk, bukan sd_1_3.
    if (jenjang === 'smk' && SMK_KELAS_KEYS.includes(legacy)) continue;
    // Akumulasi (+=), bukan timpa (=): tiga kelas memetakan ke satu grup.
    json[grup] += Number(rincian[legacy]);
  }
  return json;
}

export async function getCurrentProfile() {
  return one('SELECT * FROM sppg_profiles ORDER BY id LIMIT 1');
}

export async function buildSnapshot() {
  const institutions = await many(`
    SELECT i.*, c.kode AS category_kode, c.nama AS category_nama, c.jenis AS category_jenis
    FROM institutions i
    LEFT JOIN categories c ON c.id = i.category_id
    WHERE i.is_active = true
    ORDER BY i.urutan, i.nama
  `);

  institutions.sort((a, b) => {
    const sa = (a.tipe === 'sekolah' ? 0 : 1000) + Number(a.urutan ?? 0);
    const sb = (b.tipe === 'sekolah' ? 0 : 1000) + Number(b.urutan ?? 0);
    return sa - sb;
  });

  const raw = await many(`
    SELECT b.institution_id, b.kategori, b.kelas, COUNT(*)::int AS jumlah
    FROM beneficiaries b
    JOIN institutions i ON i.id = b.institution_id
    WHERE i.is_active = true AND b.status = 'aktif' AND b.deleted_at IS NULL
    GROUP BY b.institution_id, b.kategori, b.kelas
  `);

  const categories = await many(`
    SELECT kode, nama, jenis, grup FROM categories
    WHERE jenis = 'penerima' AND is_active = true
  `);
  const categoryMap = new Map(categories.map((c) => [c.kode, c]));

  const counts = new Map();
  for (const r of raw) {
    const instId = String(r.institution_id);
    if (!counts.has(instId)) counts.set(instId, new Map());
    const byKategori = counts.get(instId);
    const kode = r.kategori;
    if (!byKategori.has(kode)) byKategori.set(kode, new Map());
    byKategori.get(kode).set(String(r.kelas ?? ''), Number(r.jumlah));
  }

  const totals = emptyTotals();
  const kategoriJson = emptyKategoriJson();
  const rows = institutions.map((inst) => {
    const detail = emptyDetail();
    const instCounts = counts.get(String(inst.id));
    if (instCounts) {
      for (const [kode, byKelas] of instCounts) {
        for (const [kelas, jumlah] of byKelas) {
          applyCount(detail, kode, kelas === '' ? null : Number(kelas), jumlah, categoryMap);
        }
      }
    }
    deriveSmk(detail, inst.jenjang);
    detail.total = detailTotal(detail, inst.jenjang);
    addDetailToTotals(totals, detail, inst.jenjang);
    addDetailToKategoriJson(kategoriJson, detail, inst.jenjang);

    return {
      id: Number(inst.id),
      nama: inst.nama,
      tipe: inst.tipe,
      jenjang: inst.jenjang,
      category_id: inst.category_id,
      category: inst.category_kode
        ? { kode: inst.category_kode, nama: inst.category_nama, jenis: inst.category_jenis }
        : null,
      rincian: detail,
      total: detail.total,
      alamat: inst.alamat,
      latitude: inst.latitude,
      longitude: inst.longitude,
    };
  });

  return {
    totals,
    total: Object.values(totals).reduce((a, b) => a + b, 0),
    kategori_json: kategoriJson,
    institusi: rows,
  };
}

/**
 * Hitung ulang rincian SATU lembaga dari baris penerima AKTIF saat ini —
 * cermin buildSnapshot, tapi untuk satu lembaga saja. Dipakai endpoint
 * refresh arsip: setelah perubahan status dari dialog arsip tanggal
 * tertentu, rincian lembaga itu di laporan tanggal tersebut dihitung ulang
 * dari data aktif (bukan dari snapshot beku).
 */
export async function computeInstitutionDetailFromLive(institutionId) {
  const inst = await one(
    'SELECT id, jenjang FROM institutions WHERE id = $1',
    [institutionId],
  );
  if (!inst) return null;
  const raw = await many(
    `SELECT b.kategori, b.kelas, COUNT(*)::int AS jumlah
     FROM beneficiaries b
     WHERE b.institution_id = $1 AND b.status = 'aktif' AND b.deleted_at IS NULL
     GROUP BY b.kategori, b.kelas`,
    [institutionId],
  );
  const categories = await many(
    `SELECT kode, nama, jenis, grup FROM categories
     WHERE jenis = 'penerima' AND is_active = true`,
  );
  const categoryMap = new Map(categories.map((c) => [c.kode, c]));
  const detail = emptyDetail();
  for (const r of raw) {
    applyCount(detail, r.kategori, r.kelas, Number(r.jumlah), categoryMap);
  }
  deriveSmk(detail, inst.jenjang);
  detail.total = detailTotal(detail, inst.jenjang);
  return { detail, jenjang: inst.jenjang };
}

export async function genderCounts() {
  const rows = await many(`
    SELECT jenis_kelamin, COUNT(*)::int AS jumlah
    FROM beneficiaries WHERE status = 'aktif' AND deleted_at IS NULL GROUP BY jenis_kelamin
  `);
  const result = { L: 0, P: 0 };
  for (const r of rows) result[r.jenis_kelamin] = Number(r.jumlah);
  return result;
}
