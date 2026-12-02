import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { pool, query, one, many } from './db.js';
import {
  buildSnapshot,
  computeInstitutionDetailFromLive,
  DETAIL_KEYS,
  getCurrentProfile,
  genderCounts,
  GRUP_URUTAN,
  GRUP_LABELS,
  KATEGORI,
  kategoriJsonFromDetail,
  detailTotal,
  addDetailToTotals,
  addDetailToKategoriJson,
} from './snapshot.js';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const PORT = Number(process.env.API_PORT || 3001);

// Vercel serverless: export app handler
export default app;
const JWT_SECRET =
  process.env.JWT_SECRET ||
  (process.env.VERCEL === '1' ? '' : 'sppg-dev-secret-ganti-di-produksi');
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET wajib diatur pada environment production.');
}

const ALLOWED_ORIGINS = (
  process.env.CORS_ORIGINS ||
  [
    'https://sppg-penerima-manfaat-react.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ].join(',')
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
    maxAge: 86400,
  }),
);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (process.env.VERCEL === '1') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(express.json({ limit: '2mb' }));

function createRateLimiter({ windowMs, max, key }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) {
      for (const [entryKey, entry] of hits) {
        if (entry.reset <= now) hits.delete(entryKey);
      }
    }
    const entryKey = key(req);
    const current = hits.get(entryKey);
    if (!current || current.reset <= now) {
      hits.set(entryKey, { count: 1, reset: now + windowMs });
      return next();
    }
    current.count += 1;
    if (current.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((current.reset - now) / 1000)));
      return res.status(429).json({ message: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' });
    }
    return next();
  };
}

const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  key: (req) => req.ip,
});
const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: (req) => `${req.ip}|${String(req.body?.email || '').toLowerCase()}`,
});

app.use('/api', apiLimiter);

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const queryTokenAllowed = /^\/api\/(export|template)(\/|\?|$)/.test(req.originalUrl);
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : queryTokenAllowed && req.query?.token
      ? String(req.query.token)
      : null;
  if (!token) return res.status(401).json({ message: 'Belum login.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    return res.status(401).json({ message: 'Sesi berakhir. Silakan login lagi.' });
  }
}

function todayString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function hariIndo() {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long' }).format(new Date());
}

function pick(body, fields) {
  const out = {};
  for (const f of fields) if (Object.hasOwn(body || {}, f)) out[f] = body[f];
  return out;
}

function clean(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return value.trim() || null;
  return value;
}

function numOrNull(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function buildPagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

async function writeBeneficiaryHistory(action, beneficiary, institutionNama, userId, alasan, perubahan) {
  await query(
    `INSERT INTO beneficiary_histories
      (beneficiary_id, user_id, aksi, beneficiary_nama, institution_nama, kategori,
       tanggal, hari, alasan, perubahan, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,CURRENT_DATE,$7,$8,$9::json,NOW(),NOW())`,
    [
      beneficiary?.id ?? null,
      userId ?? null,
      action,
      beneficiary?.nama ?? '-',
      institutionNama ?? null,
      beneficiary?.kategori ?? null,
      hariIndo(),
      alasan ?? null,
      JSON.stringify(perubahan ?? {}),
    ],
  );
}

async function institutionName(id) {
  if (!id) return null;
  const row = await one('SELECT nama FROM institutions WHERE id = $1', [id]);
  return row?.nama ?? null;
}

/* ------------------------------------------------------------------ */
/* HEALTH + PUBLIC                                                      */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.get('/api/public/dashboard', asyncRoute(async (_req, res) => {
  const [profile, snapshot, gender, savedToday] = await Promise.all([
    getCurrentProfile(),
    buildSnapshot(),
    genderCounts(),
    one('SELECT saved_at, sumber, total, catatan FROM daily_reports WHERE tanggal = $1', [todayString()]),
  ]);

  const sekolah = snapshot.institusi.filter((i) => i.tipe === 'sekolah');
  const posyandu = snapshot.institusi.filter((i) => i.tipe === 'posyandu');
  const rekap = GRUP_URUTAN.map((kode) => ({
    kode,
    label: GRUP_LABELS[kode] || kode,
    nilai: Number(snapshot.kategori_json[kode] || 0),
  }));

  res.json({
    profile,
    tanggal: todayString(),
    snapshot,
    sekolah,
    posyandu,
    totalSekolah: sekolah.reduce((s, i) => s + i.total, 0),
    totalPosyandu: posyandu.reduce((s, i) => s + i.total, 0),
    jumlahLaki: gender.L,
    jumlahPerempuan: gender.P,
    savedToday,
    rekap,
  });
}));

/* ------------------------------------------------------------------ */
/* AUTH                                                                 */
/* ------------------------------------------------------------------ */

app.post('/api/auth/login', loginLimiter, asyncRoute(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 200) {
    return res.status(422).json({ message: 'Email atau password tidak valid.' });
  }

  const user = await one('SELECT id, name, email, password FROM users WHERE lower(email) = lower($1) LIMIT 1', [
    email,
  ]);

  const hash = user?.password?.startsWith('$2y$')
    ? '$2a$' + user.password.slice(4)
    : user?.password;
  if (!user || !hash || !bcrypt.compareSync(password, hash)) {
    return res.status(401).json({ message: 'Email atau password salah.' });
  }

  const payload = { id: Number(user.id), name: user.name, email: user.email };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h', algorithm: 'HS256' });
  return res.json({ token, user: payload });
}));

app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));

/* ------------------------------------------------------------------ */
/* OPTIONS (untuk dropdown form)                                        */
/* ------------------------------------------------------------------ */

app.get('/api/options', auth, asyncRoute(async (_req, res) => {
  const [penerima, lembaga, jenjang, institutions] = await Promise.all([
    many("SELECT kode, nama, grup FROM categories WHERE jenis='penerima' AND is_active=true ORDER BY urutan, nama"),
    many("SELECT kode, nama FROM categories WHERE jenis='lembaga' AND is_active=true ORDER BY urutan, nama"),
    many("SELECT kode, nama FROM categories WHERE jenis='jenjang' AND is_active=true ORDER BY urutan, nama"),
    many('SELECT id, nama, tipe FROM institutions WHERE is_active=true ORDER BY nama'),
  ]);
  res.json({ penerima, lembaga, jenjang, institutions });
}));

/* ------------------------------------------------------------------ */
/* DASHBOARD STATS                                                      */
/* ------------------------------------------------------------------ */

app.get('/api/dashboard', auth, asyncRoute(async (_req, res) => {
  const today = todayString();
  const [snapshot, gender, counts, recentReports, todayReport] = await Promise.all([
    buildSnapshot(),
    genderCounts(),
    one(`SELECT
           (SELECT COUNT(*)::int FROM beneficiaries WHERE status='aktif' AND deleted_at IS NULL) AS aktif,
           (SELECT COUNT(*)::int FROM beneficiaries WHERE status!='aktif' AND deleted_at IS NULL) AS nonaktif,
           (SELECT COUNT(*)::int FROM institutions WHERE is_active=true) AS lembaga,
           (SELECT COUNT(*)::int FROM categories WHERE is_active=true) AS kategori,
           (SELECT COUNT(*)::int FROM daily_reports) AS laporan,
           (SELECT COUNT(*)::int FROM institutions WHERE is_active=true AND tipe='sekolah') AS sekolah,
           (SELECT COUNT(*)::int FROM institutions WHERE is_active=true AND tipe='posyandu') AS posyandu`),
    many(`SELECT dr.id, to_char(dr.tanggal,'YYYY-MM-DD') AS tanggal, dr.total,
            dr.sumber, dr.saved_at, u.name AS saved_by_name
          FROM daily_reports dr
          LEFT JOIN users u ON u.id = dr.saved_by
          ORDER BY dr.tanggal DESC LIMIT 6`),
    one(`SELECT id, to_char(tanggal,'YYYY-MM-DD') AS tanggal, total, sumber, saved_at
         FROM daily_reports WHERE tanggal = $1 LIMIT 1`, [today]),
  ]);

  res.json({
    snapshot,
    gender,
    counts,
    todayReport,
    recent: recentReports,
    recentReports,
    rekap: GRUP_URUTAN.map((kode) => ({
      kode,
      label: GRUP_LABELS[kode] || kode,
      nilai: Number(snapshot.kategori_json[kode] || 0),
    })),
  });
}));

/* ------------------------------------------------------------------ */
/* BENEFICIARIES                                                        */
/* ------------------------------------------------------------------ */

const BENEF_FIELDS = [
  'institution_id', 'nama', 'nik', 'nisn', 'jenis_kelamin', 'kategori',
  'kelas', 'jurusan', 'status', 'bulan', 'tahun', 'keterangan',
];

function normalizeBeneficiary(input) {
  const b = pick(input, BENEF_FIELDS);
  return {
    institution_id: numOrNull(b.institution_id),
    nama: clean(b.nama),
    nik: clean(b.nik),
    nisn: clean(b.nisn),
    jenis_kelamin: clean(b.jenis_kelamin),
    kategori: clean(b.kategori),
    kelas: numOrNull(b.kelas),
    jurusan: clean(b.jurusan),
    status: clean(b.status) || 'aktif',
    bulan: numOrNull(b.bulan),
    tahun: numOrNull(b.tahun),
    keterangan: clean(b.keterangan),
  };
}

function validateBeneficiary(b) {
  if (!b.nama) return 'Nama wajib diisi.';
  if (!b.institution_id) return 'Lembaga wajib dipilih.';
  if (!b.jenis_kelamin) return 'Jenis kelamin wajib dipilih.';
  if (!b.kategori) return 'Kategori wajib dipilih.';
  return null;
}

app.get('/api/beneficiaries', auth, asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const status = String(req.query.status || '').trim();
  const institutionId = String(req.query.institution_id || '').trim();
  const kategori = String(req.query.kategori || '').trim();
  const kategoriIn =
    req.query.kategori_in === undefined
      ? null
      : String(req.query.kategori_in || '').trim();
  const jenisKelamin = String(req.query.jenis_kelamin || '').trim();
  const kelasRaw = String(req.query.kelas || '').trim();
  const kelas = kelasRaw === '' ? null : Number(kelasRaw);
  const kelasIn =
    req.query.kelas_in === undefined
      ? null
      : String(req.query.kelas_in || '').trim();
  const { page, limit, offset } = buildPagination(req);

  // Daftar biasa TIDAK PERNAH menampilkan baris Sampah: yang dihapus
  // (deleted_at terisi) hanya terlihat di GET /api/beneficiaries/trash.
  const clauses = ['b.deleted_at IS NULL'];
  const params = [];
  if (q) {
    params.push(`%${q}%`);
    const i = params.length;
    clauses.push(`(b.nama ILIKE $${i} OR COALESCE(b.nik,'') ILIKE $${i} OR COALESCE(b.nisn,'') ILIKE $${i} OR COALESCE(i.nama,'') ILIKE $${i})`);
  }
  if (status) {
    params.push(status);
    clauses.push(`b.status = $${params.length}`);
  }
  if (institutionId) {
    params.push(Number(institutionId));
    clauses.push(`b.institution_id = $${params.length}`);
  }
  if (kategoriIn !== null) {
    // Daftar kategori (dialog detail lembaga): kategorinya dibatasi ke
    // milik lembaga itu dan terpilih semua secara default. Daftar kosong
    // berarti tidak ada kategori yang cocok (ANY dari himpunan kosong).
    const list = kategoriIn.split(',').map((s) => s.trim()).filter(Boolean);
    params.push(list);
    clauses.push(`b.kategori = ANY($${params.length})`);
    if (kelasIn !== null) {
      // Kelas hanya membatasi baris berkategori kelas (sd/smk); baris
      // tanpa kelas (guru, balita, bumil, busui, kader, tk_paud) tetap
      // lolos. Bila tidak ada kelas yang dipilih, hanya baris tanpa
      // kelas yang lolos.
      const kelasList = kelasIn
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n));
      if (kelasList.length > 0) {
        params.push(kelasList);
        clauses.push(
          `(b.kelas = ANY($${params.length}) OR b.kelas IS NULL)`,
        );
      } else {
        clauses.push(`b.kelas IS NULL`);
      }
    }
  } else {
    if (kategori) {
      params.push(kategori);
      clauses.push(`b.kategori = $${params.length}`);
    }
    if (kelas !== null && Number.isFinite(kelas)) {
      params.push(kelas);
      clauses.push(`b.kelas = $${params.length}`);
    }
  }
  if (jenisKelamin) {
    params.push(jenisKelamin);
    clauses.push(`b.jenis_kelamin = $${params.length}`);
  }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';

  const totalRow = await one(`SELECT COUNT(*)::int AS n FROM beneficiaries b LEFT JOIN institutions i ON i.id = b.institution_id ${where}`, params);
  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const data = await many(
    `SELECT b.*, i.nama AS institution_nama, i.tipe AS institution_tipe
     FROM beneficiaries b LEFT JOIN institutions i ON i.id = b.institution_id
     ${where}
     ORDER BY b.id DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params,
  );

  res.json({ data, total: totalRow?.n ?? 0, page, limit });
}));

app.post('/api/beneficiaries', auth, asyncRoute(async (req, res) => {
  const body = req.body || {};

  if (body.input_mode === 'agregat') {
    const b = normalizeBeneficiary({
      ...body,
      nama: 'placeholder',
      jenis_kelamin: 'L',
      nik: null,
      nisn: null,
      jurusan: null,
    });
    const error = validateBeneficiary(b);
    if (error) return res.status(422).json({ message: error });

    const institution = await one('SELECT nama FROM institutions WHERE id = $1', [b.institution_id]);
    const jumlah = Math.min(10000, Math.max(1, Number(body.jumlah) || 100));
    const kelasLabel = b.kelas ? ` (Kelas ${b.kelas})` : '';
    const baseName = `Penerima Manfaat ${institution?.nama ?? ''}${kelasLabel}`;
    const keterangan = b.keterangan || 'Diinput via rekapitulasi jumlah/agregat.';

    const values = [
      b.institution_id, null, null, null, 'L', b.kategori, b.kelas, null,
      b.status || 'aktif', b.bulan, b.tahun, keterangan,
    ];
    const placeholders = BENEF_FIELDS.map((_, i) => `$${i + 1}`).join(', ');

    for (let index = 1; index <= jumlah; index += 1) {
      values[1] = `${baseName} #${index}`;
      const row = await one(
        `INSERT INTO beneficiaries (${BENEF_FIELDS.join(', ')}, created_at, updated_at)
         VALUES (${placeholders}, NOW(), NOW()) RETURNING *`,
        values,
      );
      await writeBeneficiaryHistory(
        'dibuat', row, institution?.nama ?? null, req.user?.id,
        clean(body.alasan) || 'Diinput via rekapitulasi jumlah/agregat.', row,
      );
    }

    return res.status(201).json({ ok: true, created: jumlah });
  }

  const b = normalizeBeneficiary(body);
  const error = validateBeneficiary(b);
  if (error) return res.status(422).json({ message: error });

  const values = BENEF_FIELDS.map((f) => b[f]);
  const placeholders = BENEF_FIELDS.map((_, i) => `$${i + 1}`).join(', ');
  const row = await one(
    `INSERT INTO beneficiaries (${BENEF_FIELDS.join(', ')}, created_at, updated_at)
     VALUES (${placeholders}, NOW(), NOW()) RETURNING *`,
    values,
  );

  await writeBeneficiaryHistory(
    'dibuat', row, await institutionName(row.institution_id), req.user?.id,
    clean(body.alasan) || 'Dibuat dari aplikasi React', row,
  );
  res.status(201).json(row);
}));

app.put('/api/beneficiaries/:id', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  // Baris Sampah tidak bisa diubah langsung — pulihkan dulu dari Sampah.
  const before = await one('SELECT * FROM beneficiaries WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (!before) return res.status(404).json({ message: 'Penerima tidak ditemukan.' });

  const b = normalizeBeneficiary(req.body);
  const error = validateBeneficiary(b);
  if (error) return res.status(422).json({ message: error });

  const fields = [...BENEF_FIELDS];
  const params = fields.map((f) => b[f]);
  params.push(id);
  const idIdx = params.length;
  const sets = fields.map((f, i) => `${f} = $${i + 1}`).join(', ');
  const row = await one(
    `UPDATE beneficiaries SET ${sets}, updated_at = NOW() WHERE id = $${idIdx} RETURNING *`,
    params,
  );

  const perubahan = {};
  for (const f of fields) if (String(before[f]) !== String(row[f])) perubahan[f] = { dari: before[f], ke: row[f] };
  await writeBeneficiaryHistory(
    'diperbarui', row, await institutionName(row.institution_id), req.user?.id,
    clean(req.body?.alasan) || 'Diubah dari aplikasi React', perubahan,
  );
  res.json(row);
}));

/* Hapus penerima = PINDAH KE SAMPAH, bukan hapus permanen. Baris tetap
   tersimpan (status aslinya dipertahankan) dan bisa dipulihkan lewat
   POST /api/beneficiaries/:id/restore. Alasan wajib dicatat di riwayat. */
app.delete('/api/beneficiaries/:id', auth, requireAdmin, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const alasan =
    clean(req.query.alasan) ||
    clean(req.body?.alasan) ||
    'Dihapus dari aplikasi React';
  const before = await one('SELECT * FROM beneficiaries WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (!before) return res.status(404).json({ message: 'Penerima tidak ditemukan.' });

  await writeBeneficiaryHistory(
    'dihapus', before, await institutionName(before.institution_id), req.user?.id,
    alasan,
    before,
  );
  await query(
    'UPDATE beneficiaries SET deleted_at = NOW(), deleted_reason = $2, deleted_by = $3, updated_at = NOW() WHERE id = $1',
    [id, alasan, req.user?.id ?? null],
  );
  res.json({ ok: true });
}));

/* Pulihkan penerima dari Sampah: status kembali seperti sebelum dihapus
   (status tidak pernah diubah saat masuk Sampah). */
app.post('/api/beneficiaries/:id/restore', auth, requireAdmin, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const alasan = clean(req.body?.alasan) || 'Dipulihkan dari Sampah.';
  const before = await one('SELECT * FROM beneficiaries WHERE id = $1 AND deleted_at IS NOT NULL', [id]);
  if (!before) return res.status(404).json({ message: 'Penerima tidak ditemukan di Sampah.' });

  const row = await one(
    `UPDATE beneficiaries
     SET deleted_at = NULL, deleted_reason = NULL, deleted_by = NULL, updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id],
  );
  await writeBeneficiaryHistory(
    'dipulihkan', row, await institutionName(row.institution_id), req.user?.id,
    alasan,
    { status: { dari: 'sampah', ke: row.status } },
  );
  res.json(row);
}));

/* Daftar isi Sampah: baris penerima yang dihapus beserta alasan, tanggal,
   dan siapa yang menghapus. Dipakai halaman Sampah (/admin/trash). */
app.get('/api/beneficiaries/trash', auth, asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const { page, limit, offset } = buildPagination(req);
  const clauses = ['b.deleted_at IS NOT NULL'];
  const params = [];
  if (q) {
    params.push(`%${q}%`);
    const i = params.length;
    clauses.push(`(b.nama ILIKE $${i} OR COALESCE(b.nik,'') ILIKE $${i} OR COALESCE(b.nisn,'') ILIKE $${i} OR COALESCE(i.nama,'') ILIKE $${i})`);
  }
  const where = 'WHERE ' + clauses.join(' AND ');

  const totalRow = await one(`SELECT COUNT(*)::int AS n FROM beneficiaries b LEFT JOIN institutions i ON i.id = b.institution_id ${where}`, params);
  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const data = await many(
    `SELECT b.*, i.nama AS institution_nama, i.tipe AS institution_tipe,
       u.name AS deleted_by_name
     FROM beneficiaries b LEFT JOIN institutions i ON i.id = b.institution_id
     LEFT JOIN users u ON u.id = b.deleted_by
     ${where}
     ORDER BY b.deleted_at DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params,
  );

  res.json({ data, total: totalRow?.n ?? 0, page, limit });
}));

/* ------------------------------------------------------------------ */
/* INSTITUTIONS                                                         */
/* ------------------------------------------------------------------ */

const INST_FIELDS = [
  'nama', 'tipe', 'jenjang', 'category_id', 'alamat', 'penanggung_jawab',
  'telepon', 'urutan', 'is_active', 'latitude', 'longitude',
];

function normalizeInstitution(input) {
  return {
    nama: clean(input?.nama),
    tipe: clean(input?.tipe) || 'sekolah',
    jenjang: clean(input?.jenjang),
    category_id: numOrNull(input?.category_id),
    alamat: clean(input?.alamat),
    penanggung_jawab: clean(input?.penanggung_jawab),
    telepon: clean(input?.telepon),
    urutan: numOrNull(input?.urutan) ?? 0,
    is_active: input?.is_active === undefined ? true : Boolean(input.is_active),
    latitude: numOrNull(input?.latitude),
    longitude: numOrNull(input?.longitude),
  };
}

const INST_SELECT = `
  SELECT i.*, c.nama AS category_nama,
    (SELECT COUNT(*)::int FROM beneficiaries b WHERE b.institution_id = i.id AND b.status = 'aktif' AND b.deleted_at IS NULL) AS jumlah_penerima
  FROM institutions i LEFT JOIN categories c ON c.id = i.category_id
`;

app.get('/api/institutions', auth, asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const params = [];
  let where = '';
  if (q) {
    params.push(`%${q}%`);
    where = `WHERE i.nama ILIKE $${params.length} OR i.alamat ILIKE $${params.length}`;
  }
  const data = await many(`${INST_SELECT} ${where} ORDER BY i.tipe, i.urutan, i.nama`, params);
  res.json({ data });
}));

app.post('/api/institutions', auth, asyncRoute(async (req, res) => {
  const v = normalizeInstitution(req.body);
  if (!v.nama) return res.status(422).json({ message: 'Nama lembaga wajib diisi.' });
  const values = INST_FIELDS.map((f) => v[f]);
  const row = await one(
    `INSERT INTO institutions (${INST_FIELDS.join(', ')}, created_at, updated_at)
     VALUES (${INST_FIELDS.map((_, i) => `$${i + 1}`).join(', ')}, NOW(), NOW()) RETURNING *`,
    values,
  );
  res.status(201).json(row);
}));

app.put('/api/institutions/:id', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const v = normalizeInstitution(req.body);
  if (!v.nama) return res.status(422).json({ message: 'Nama lembaga wajib diisi.' });
  const params = INST_FIELDS.map((f) => v[f]);
  params.push(id);
  const row = await one(
    `UPDATE institutions SET ${INST_FIELDS.map((f, i) => `${f} = $${i + 1}`).join(', ')}, updated_at = NOW()
     WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!row) return res.status(404).json({ message: 'Lembaga tidak ditemukan.' });
  res.json(row);
}));

app.delete('/api/institutions/:id', auth, requireAdmin, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  // Sengaja menghitung SEMUA baris penerima, termasuk yang di Sampah:
  // FK beneficiaries → institutions memakai ON DELETE CASCADE, jadi
  // menghapus lembaga akan menghapus permanen penerima di bawahnya
  // (termasuk yang di Sampah). Selama masih ada penerima apa pun,
  // lembaga tidak boleh dihapus.
  const used = await one('SELECT COUNT(*)::int AS n FROM beneficiaries WHERE institution_id = $1', [id]);
  if (used?.n > 0) return res.status(400).json({ message: `Lembaga masih memiliki ${used.n} penerima. Pindahkan dulu.` });
  await query('DELETE FROM institutions WHERE id = $1', [id]);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ */
/* CATEGORIES                                                           */
/* ------------------------------------------------------------------ */

const CAT_FIELDS = ['kode', 'nama', 'jenis', 'grup', 'urutan', 'is_active', 'keterangan', 'has_class'];

function normalizeCategory(input) {
  return {
    kode: clean(input?.kode),
    nama: clean(input?.nama),
    jenis: clean(input?.jenis) || 'penerima',
    grup: clean(input?.grup),
    urutan: numOrNull(input?.urutan) ?? 0,
    is_active: input?.is_active === undefined ? true : Boolean(input.is_active),
    keterangan: clean(input?.keterangan),
    has_class: input?.has_class === undefined ? false : Boolean(input.has_class),
  };
}

const CAT_SELECT = `
  SELECT c.*,
    (SELECT COUNT(*)::int FROM beneficiaries b WHERE b.kategori = c.kode AND b.deleted_at IS NULL) AS usage_count,
    (SELECT COUNT(*)::int FROM institutions i WHERE i.category_id = c.id) AS institution_count
  FROM categories c
`;

app.get('/api/categories', auth, asyncRoute(async (req, res) => {
  const data = await many(`${CAT_SELECT} ORDER BY c.jenis, c.urutan, c.nama`);
  res.json({ data });
}));

app.post('/api/categories', auth, asyncRoute(async (req, res) => {
  const v = normalizeCategory(req.body);
  if (!v.kode || !v.nama) return res.status(422).json({ message: 'Kode dan nama wajib diisi.' });
  const row = await one(
    `INSERT INTO categories (${CAT_FIELDS.join(', ')}, created_at, updated_at)
     VALUES (${CAT_FIELDS.map((_, i) => `$${i + 1}`).join(', ')}, NOW(), NOW()) RETURNING *`,
    CAT_FIELDS.map((f) => v[f]),
  );
  res.status(201).json(row);
}));

app.put('/api/categories/:id', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const v = normalizeCategory(req.body);
  if (!v.kode || !v.nama) return res.status(422).json({ message: 'Kode dan nama wajib diisi.' });
  const params = CAT_FIELDS.map((f) => v[f]);
  params.push(id);
  const row = await one(
    `UPDATE categories SET ${CAT_FIELDS.map((f, i) => `${f} = $${i + 1}`).join(', ')}, updated_at = NOW()
     WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!row) return res.status(404).json({ message: 'Kategori tidak ditemukan.' });
  res.json(row);
}));

app.delete('/api/categories/:id', auth, requireAdmin, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const used = await one(
    `SELECT
       (SELECT COUNT(*)::int FROM beneficiaries WHERE kategori = (SELECT kode FROM categories WHERE id = $1) AND deleted_at IS NULL) AS beneficiary_count,
       (SELECT COUNT(*)::int FROM institutions WHERE category_id = $1) AS institution_count`,
    [id],
  );
  if ((used?.beneficiary_count ?? 0) > 0 || (used?.institution_count ?? 0) > 0) {
    return res.status(400).json({ message: 'Kategori masih digunakan. Hapus/nonaktifkan saja.' });
  }
  await query('DELETE FROM categories WHERE id = $1', [id]);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ */
/* DAILY REPORTS                                                        */
/* ------------------------------------------------------------------ */

app.get('/api/daily-reports', auth, asyncRoute(async (req, res) => {
  const { page, limit, offset } = buildPagination(req);
  const total = await one('SELECT COUNT(*)::int AS n FROM daily_reports');
  const data = await many(
    `SELECT dr.*, u.name AS saved_by_name FROM daily_reports dr
     LEFT JOIN users u ON u.id = dr.saved_by
     ORDER BY dr.tanggal DESC LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  res.json({ data, total: total?.n ?? 0, page, limit });
}));

app.get('/api/daily-reports/:id', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const report = await one(
    `SELECT dr.*, u.name AS saved_by_name FROM daily_reports dr
     LEFT JOIN users u ON u.id = dr.saved_by WHERE dr.id = $1`,
    [id],
  );
  if (!report) return res.status(404).json({ message: 'Laporan tidak ditemukan.' });
  const details = await many(
    `SELECT d.*, i.nama AS institution_nama, i.tipe AS institution_tipe
     FROM daily_report_details d LEFT JOIN institutions i ON i.id = d.institution_id
     WHERE d.daily_report_id = $1 ORDER BY i.tipe, i.urutan, i.nama`,
    [id],
  );
  res.json({ report, details });
}));

app.post('/api/daily-reports/save', auth, asyncRoute(async (req, res) => {
  const snapshot = await buildSnapshot();
  const tanggal = String(req.body?.tanggal || todayString());
  // Tanggal laporan harus format tanggal yang benar dan tidak melebihi
  // hari ini — aturan yang sama seperti "Simpan untuk Tanggal Tertentu"
  // di antarmuka. Tanpa ini, API menerima tanggal apa pun termasuk masa
  // depan dan string sembarang (yang baru gagal di database).
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || tanggal > todayString()) {
    return res.status(422).json({ message: 'Tanggal tidak valid atau melebihi hari ini.' });
  }
  // Sumber hanya nilai yang dikenal aplikasi. Nilai lama 'cron' (yang
  // dulu dikirim formulir laporan untuk "Otomatis") dikanonikalisasi
  // menjadi 'otomatis' agar laporan mingguan mengenalinya; string bebas
  // lain jatuh ke 'manual' supaya label/rekap tidak rusak.
  const sumberRaw = String(req.body?.sumber || 'manual');
  const sumber =
    sumberRaw === 'cron'
      ? 'otomatis'
      : ['manual', 'otomatis'].includes(sumberRaw)
        ? sumberRaw
        : 'manual';
  const catatan = clean(req.body?.catatan);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const before = await client.query('SELECT total FROM daily_reports WHERE tanggal = $1', [tanggal]);
    const totalSebelum = before.rows[0]?.total ?? 0;

    const totals = snapshot.totals;
    const cols = [...Object.keys(totals), 'total', 'sumber', 'saved_by', 'saved_at', 'catatan', 'kategori_json'];
    const values = [
      ...Object.values(totals),
      snapshot.total,
      sumber,
      req.user?.id ?? null,
      new Date(),
      catatan,
      JSON.stringify(snapshot.kategori_json),
    ];
    const placeholders = cols.map((_, i) => `$${i + 2}`).join(', ');
    const updates = cols
      .filter((c) => c !== 'tanggal')
      .map((c, i) => `${c} = EXCLUDED.${c}`)
      .join(', ');

    const saved = await client.query(
      `INSERT INTO daily_reports (tanggal, ${cols.join(', ')}, created_at, updated_at)
       VALUES ($1, ${placeholders}, NOW(), NOW())
       ON CONFLICT (tanggal) DO UPDATE SET ${updates}, updated_at = NOW()
       RETURNING *`,
      [tanggal, ...values],
    );

    await client.query('DELETE FROM daily_report_details WHERE daily_report_id = $1', [saved.rows[0].id]);

    for (const row of snapshot.institusi) {
      const detail = row.rincian;
      const detailCols = [
        'tk_paud', 'kelas_1', 'kelas_2', 'kelas_3', 'kelas_4', 'kelas_5', 'kelas_6',
        'smk', 'guru', 'balita', 'bumil', 'busui', 'kader', 'total',
      ];
      const detailValues = [
        ...detailCols.map((k) => Number(detail[k] || 0)),
        JSON.stringify(kategoriJsonFromDetail(detail, row.jenjang)),
      ];
      await client.query(
        `INSERT INTO daily_report_details
          (daily_report_id, institution_id, ${detailCols.join(', ')}, kategori_json, created_at, updated_at)
         VALUES ($1, $2, ${detailCols.map((_, i) => `$${i + 3}`).join(', ')}, $${detailCols.length + 3}, NOW(), NOW())`,
        [saved.rows[0].id, row.id, ...detailValues],
      );
    }

    await client.query(
      `INSERT INTO audit_logs
        (user_id, tanggal_data, aksi, sumber, total_sebelum, total_sesudah, selisih, catatan, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),NOW())`,
      [
        req.user?.id ?? null,
        tanggal,
        before.rowCount ? 'update' : 'simpan',
        sumber,
        totalSebelum,
        snapshot.total,
        snapshot.total - totalSebelum,
        catatan,
      ],
    );

    await client.query('COMMIT');
    res.json({ report: saved.rows[0], total: snapshot.total });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

/* Ubah rincian satu lembaga pada laporan harian yang sudah tersimpan.
   Dipakai halaman Data Penerima Manfaat (mode arsip) untuk mengoreksi
   angka per lembaga per tanggal tanpa mengubah data LIVE. */
/**
 * Hitung ulang agregat satu laporan dari SEMUA baris detailnya
 * (cermin logika buildSnapshot / addDetailToTotals). Dipakai bersama oleh
 * PUT detail rincian dan POST refresh rincian — satu sumber kebenaran
 * supaya total tanggal selalu konsisten dengan jumlah baris detail.
 */
async function recomputeReportTotals(client, reportId) {
  const all = await client.query(
    `SELECT d.*, i.jenjang AS institution_jenjang
     FROM daily_report_details d
     LEFT JOIN institutions i ON i.id = d.institution_id
     WHERE d.daily_report_id = $1`,
    [reportId],
  );
  const totals = Object.fromEntries(Object.keys(KATEGORI).map((key) => [key, 0]));
  const kategoriJson = Object.fromEntries(GRUP_URUTAN.map((key) => [key, 0]));
  for (const row of all.rows) {
    const rowJenjang = row.institution_jenjang ?? null;
    addDetailToTotals(totals, row, rowJenjang);
    addDetailToKategoriJson(kategoriJson, row, rowJenjang);
  }
  return {
    totals,
    kategoriJson,
    total: Object.values(totals).reduce((a, b) => a + b, 0),
  };
}

app.put(
  '/api/daily-reports/:tanggal/details/:institution_id',
  auth,
  asyncRoute(async (req, res) => {
    const tanggal = String(req.params.tanggal || '').slice(0, 10);
    const institutionId = Number(req.params.institution_id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !Number.isInteger(institutionId)) {
      return res.status(400).json({ message: 'Tanggal atau lembaga tidak valid.' });
    }

    const reportRow = await one('SELECT * FROM daily_reports WHERE tanggal = $1', [tanggal]);
    if (!reportRow) {
      return res.status(404).json({ message: 'Laporan tidak ditemukan.' });
    }

    const before = await one(
      `SELECT d.*, i.nama AS institution_nama, i.jenjang AS institution_jenjang
       FROM daily_report_details d
       LEFT JOIN institutions i ON i.id = d.institution_id
       WHERE d.daily_report_id = $1 AND d.institution_id = $2`,
      [reportRow.id, institutionId],
    );
    if (!before) {
      return res
        .status(404)
        .json({ message: 'Rincian lembaga tidak ditemukan untuk laporan ini.' });
    }

    const body = req.body || {};
    const updates = {};
    for (const key of DETAIL_KEYS) {
      if (!Object.hasOwn(body, key)) continue;
      const raw = body[key];
      const value =
        typeof raw === 'number' ? raw : /^\d+$/.test(String(raw)) ? Number(raw) : Number.NaN;
      if (!Number.isInteger(value) || value < 0) {
        return res
          .status(422)
          .json({ message: `Nilai ${key} harus bilangan bulat 0 atau lebih.` });
      }
      updates[key] = value;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(422).json({ message: 'Tidak ada rincian yang diubah.' });
    }

    const next = {};
    for (const key of DETAIL_KEYS) next[key] = Number(before[key] || 0);
    Object.assign(next, updates);
    const jenjang = before.institution_jenjang ?? null;
    if (jenjang === 'smk') {
      // Kolom smk baris SMK adalah turunan Kelas 1-3, bukan angka yang
      // diubah langsung: hitung ulang dari kelas yang baru (nilai smk di
      // body, bila ada, diabaikan). Baris arsip lama (kelas_1..3 masih 0,
      // smk tersimpan gabungan): selama kelas belum diisi, pertahankan
      // smk lama supaya total tidak jatuh.
      const beforeKelas =
        Number(before.kelas_1 || 0) +
        Number(before.kelas_2 || 0) +
        Number(before.kelas_3 || 0);
      const nextKelas =
        Number(next.kelas_1 || 0) +
        Number(next.kelas_2 || 0) +
        Number(next.kelas_3 || 0);
      if (nextKelas === 0 && beforeKelas === 0) {
        next.smk = Number(before.smk || 0);
      } else {
        // Sisa smk tanpa kelas (biasanya 0) dipertahankan dari sebelum edit.
        const lump =
          beforeKelas > 0
            ? Math.max(0, Number(before.smk || 0) - beforeKelas)
            : 0;
        next.smk = nextKelas + lump;
      }
    }
    next.total = detailTotal(next, jenjang);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const detailCols = [...DETAIL_KEYS, 'total'];
      const detailValues = [
        ...detailCols.map((key) => next[key]),
        JSON.stringify(kategoriJsonFromDetail(next, jenjang)),
      ];
      const updated = await client.query(
        `UPDATE daily_report_details
         SET ${detailCols.map((c, i) => `${c} = $${i + 1}`).join(', ')},
             kategori_json = $${detailCols.length + 1}, updated_at = NOW()
         WHERE id = $${detailCols.length + 2} RETURNING *`,
        [...detailValues, before.id],
      );

      // Hitung ulang agregat laporan dari SEMUA baris detail
      // (cermin logika buildSnapshot / addDetailToTotals).
      const { totals, kategoriJson, total: totalBaru } =
        await recomputeReportTotals(client, reportRow.id);
      const totalSebelum = Number(reportRow.total || 0);

      const reportCols = [...Object.keys(KATEGORI), 'total'];
      const reportValues = [...Object.keys(KATEGORI).map((key) => totals[key]), totalBaru];
      const saved = await client.query(
        `UPDATE daily_reports
         SET ${reportCols.map((c, i) => `${c} = $${i + 1}`).join(', ')},
             kategori_json = $${reportCols.length + 1}, updated_at = NOW()
         WHERE id = $${reportCols.length + 2} RETURNING *`,
        [...reportValues, JSON.stringify(kategoriJson), reportRow.id],
      );

      await client.query(
        `INSERT INTO audit_logs
          (user_id, tanggal_data, aksi, sumber, total_sebelum, total_sesudah, selisih, catatan, created_at, updated_at)
         VALUES ($1,$2,'update','manual',$3,$4,$5,$6,NOW(),NOW())`,
        [
          req.user?.id ?? null,
          tanggal,
          totalSebelum,
          totalBaru,
          totalBaru - totalSebelum,
          `Ubah rincian ${before.institution_nama ?? 'lembaga'} pada laporan ${tanggal}.`,
        ],
      );

      await client.query('COMMIT');
      res.json({ report: saved.rows[0], detail: updated.rows[0], total: totalBaru });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }),
);

/**
 * UBAH RINCIAN LEMBAGA TERHADAP DATA LIVE (tanggal hari ini).
 *
 * Berbeda dengan PUT detail arsip di atas yang mengubah angka snapshot
 * beku: angka LIVE dihitung dari baris penerima aktif (buildSnapshot),
 * jadi mengubah snapshot tidak akan terlihat. Endpoint ini menyesuaikan
 * baris penerima itu sendiri supaya angka live benar-benar berubah:
 * - Jumlah naik: tambah baris agregat (cermin POST /api/beneficiaries
 *   input_mode agregat — nama "Penerima Manfaat <lembaga> #n").
 * - Jumlah turun: nonaktifkan baris agregat TERBARU dulu; baris bernama
 *   tidak pernah disentuh otomatis — bila baris agregat tidak cukup,
 *   seluruh perubahan dibatalkan (422) dan pengguna diminta menonaktifkan
 *   manual lewat daftar penerima.
 * Setelah commit, perubahan dipropagasikan maju ke arsip hari ini dan
 * sesudahnya (refreshInstitutionFromDate); arsip sebelumnya tidak
 * disentuh — cermin semantik tanggal berlaku propagasi live → arsip.
 */
const LIVE_DETAIL_LABEL = {
  tk_paud: 'TK/PAUD',
  kelas_1: 'Kelas 1',
  kelas_2: 'Kelas 2',
  kelas_3: 'Kelas 3',
  kelas_4: 'Kelas 4',
  kelas_5: 'Kelas 5',
  kelas_6: 'Kelas 6',
  guru: 'Guru',
  balita: 'Balita',
  bumil: 'Ibu Hamil',
  busui: 'Ibu Menyusui',
  kader: 'Kader',
};

/** Kunci rincian yang bisa diubah per tipe/jenjang — cermin editableFields di DataPenerimaManfaat.tsx. */
function liveEditableKeys(tipe, jenjang) {
  if (tipe === 'posyandu') return ['balita', 'bumil', 'busui', 'kader'];
  if (jenjang === 'tk_paud') return ['tk_paud', 'guru'];
  if (jenjang === 'sd')
    return ['kelas_1', 'kelas_2', 'kelas_3', 'kelas_4', 'kelas_5', 'kelas_6', 'guru'];
  if (jenjang === 'smk') return ['kelas_1', 'kelas_2', 'kelas_3', 'guru'];
  return ['guru'];
}

/** Petakan kunci rincian ke (kategori, kelas) baris penerima — cermin applyCount di snapshot.js. */
function liveDetailBucket(key, jenjang) {
  if (
    key === 'tk_paud' ||
    key === 'guru' ||
    key === 'balita' ||
    key === 'bumil' ||
    key === 'busui' ||
    key === 'kader'
  ) {
    return { kategori: key, kelas: null };
  }
  if (key.startsWith('kelas_')) {
    return {
      kategori: jenjang === 'smk' ? 'smk' : 'sd',
      kelas: Number(key.slice('kelas_'.length)),
    };
  }
  return null;
}

app.put(
  '/api/institutions/:id/live-detail',
  auth,
  asyncRoute(async (req, res) => {
    const institutionId = Number(req.params.id);
    if (!Number.isInteger(institutionId)) {
      return res.status(400).json({ message: 'Lembaga tidak valid.' });
    }
    const inst = await one(
      'SELECT id, nama, tipe, jenjang FROM institutions WHERE id = $1',
      [institutionId],
    );
    if (!inst) {
      return res.status(404).json({ message: 'Lembaga tidak ditemukan.' });
    }

    const editable = liveEditableKeys(inst.tipe, inst.jenjang);
    const body = req.body || {};
    const targets = {};
    for (const key of editable) {
      if (!Object.hasOwn(body, key)) continue;
      const raw = body[key];
      const value =
        typeof raw === 'number'
          ? raw
          : /^\d+$/.test(String(raw))
            ? Number(raw)
            : Number.NaN;
      if (!Number.isInteger(value) || value < 0) {
        return res
          .status(422)
          .json({ message: `Nilai ${key} harus bilangan bulat 0 atau lebih.` });
      }
      targets[key] = value;
    }
    if (Object.keys(targets).length === 0) {
      return res.status(422).json({ message: 'Tidak ada rincian yang diubah.' });
    }

    const computed = await computeInstitutionDetailFromLive(institutionId);
    if (!computed) {
      return res.status(404).json({ message: 'Lembaga tidak ditemukan.' });
    }
    const before = computed.detail;
    const beforeTotal = Number(before.total || 0);
    const today = todayString();
    const bulanNow = Number(today.slice(5, 7));
    const tahunNow = Number(today.slice(0, 4));

    const createdRows = [];
    const deactivatedRows = [];
    const client = await pool.connect();
    let next;
    try {
      await client.query('BEGIN');
      next = { ...before };
      for (const key of Object.keys(targets)) {
        const target = targets[key];
        const current = Number(before[key] || 0);
        const delta = target - current;
        if (delta === 0) {
          next[key] = target;
          continue;
        }
        const bucket = liveDetailBucket(key, inst.jenjang);
        const kelasCond =
          bucket.kelas === null ? 'b.kelas IS NULL' : `b.kelas = ${bucket.kelas}`;
        if (delta > 0) {
          const kelasLabel = bucket.kelas ? ` (Kelas ${bucket.kelas})` : '';
          const baseName = `Penerima Manfaat ${inst.nama}${kelasLabel}`;
          const existing = await client.query(
            `SELECT COUNT(*)::int AS n FROM beneficiaries b
             WHERE b.institution_id = $1 AND b.kategori = $2 AND ${kelasCond}
               AND b.deleted_at IS NULL AND b.nama LIKE 'Penerima Manfaat %'`,
            [institutionId, bucket.kategori],
          );
          let index = Number(existing.rows[0]?.n || 0);
          const placeholders = BENEF_FIELDS.map((_, i) => `$${i + 1}`).join(', ');
          for (let i = 0; i < delta; i += 1) {
            index += 1;
            const values = [
              institutionId,
              `${baseName} #${index}`,
              null,
              null,
              'L',
              bucket.kategori,
              bucket.kelas,
              null,
              'aktif',
              bulanNow,
              tahunNow,
              'Diinput via rekapitulasi jumlah/agregat.',
            ];
            const inserted = await client.query(
              `INSERT INTO beneficiaries (${BENEF_FIELDS.join(', ')}, created_at, updated_at)
               VALUES (${placeholders}, NOW(), NOW()) RETURNING *`,
              values,
            );
            createdRows.push(inserted.rows[0]);
          }
          next[key] = target;
        } else {
          const need = -delta;
          const rows = await client.query(
            `SELECT * FROM beneficiaries b
             WHERE b.institution_id = $1 AND b.kategori = $2 AND ${kelasCond}
               AND b.status = 'aktif' AND b.deleted_at IS NULL
               AND b.nama LIKE 'Penerima Manfaat %'
             ORDER BY b.id DESC LIMIT $3`,
            [institutionId, bucket.kategori, need],
          );
          if (rows.rows.length < need) {
            const named = await client.query(
              `SELECT COUNT(*)::int AS n FROM beneficiaries b
               WHERE b.institution_id = $1 AND b.kategori = $2 AND ${kelasCond}
                 AND b.status = 'aktif' AND b.deleted_at IS NULL
                 AND b.nama NOT LIKE 'Penerima Manfaat %'`,
              [institutionId, bucket.kategori],
            );
            const namedCount = Number(named.rows[0]?.n || 0);
            const err = new Error(
              `${LIVE_DETAIL_LABEL[key] ?? key} hanya memiliki ${rows.rows.length} baris agregat yang bisa dinonaktifkan, padahal perlu dikurangi ${need}.` +
                (namedCount > 0
                  ? ` Masih ada ${namedCount} penerima bernama — nonaktifkan manual lewat daftar penerima.`
                  : ''),
            );
            err.status = 422;
            throw err;
          }
          for (const row of rows.rows) {
            const updated = await client.query(
              `UPDATE beneficiaries SET status = 'non_aktif', updated_at = NOW()
               WHERE id = $1 RETURNING *`,
              [row.id],
            );
            deactivatedRows.push(updated.rows[0]);
          }
          next[key] = target;
        }
      }
      // SMK: kolom smk diturunkan dari Kelas 1-3 (cermin PUT detail arsip).
      if (inst.jenjang === 'smk') {
        const beforeKelas =
          Number(before.kelas_1 || 0) +
          Number(before.kelas_2 || 0) +
          Number(before.kelas_3 || 0);
        const nextKelas =
          Number(next.kelas_1 || 0) +
          Number(next.kelas_2 || 0) +
          Number(next.kelas_3 || 0);
        const lump =
          beforeKelas > 0
            ? Math.max(0, Number(before.smk || 0) - beforeKelas)
            : 0;
        next.smk =
          nextKelas === 0 && beforeKelas === 0
            ? Number(before.smk || 0)
            : nextKelas + lump;
      }
      const newTotal = detailTotal(next, inst.jenjang);
      await client.query(
        `INSERT INTO audit_logs
          (user_id, tanggal_data, aksi, sumber, total_sebelum, total_sesudah, selisih, catatan, created_at, updated_at)
         VALUES ($1,$2,'update','manual',$3,$4,$5,$6,NOW(),NOW())`,
        [
          req.user?.id ?? null,
          today,
          beforeTotal,
          newTotal,
          newTotal - beforeTotal,
          `Ubah rincian ${inst.nama} (data live) pada ${today}.`,
        ],
      );
      await client.query('COMMIT');
      next.total = newTotal;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Sudah commit/rollback — abaikan.
      }
      if (err.status === 422) {
        return res.status(422).json({ message: err.message });
      }
      throw err;
    } finally {
      client.release();
    }

    // Riwayat per baris (di luar transaksi; kegagalan di sini tidak
    // membatalkan perubahan rincian yang sudah tersimpan).
    for (const row of createdRows) {
      try {
        await writeBeneficiaryHistory(
          'dibuat',
          row,
          inst.nama,
          req.user?.id,
          'Ditambah lewat Ubah Rincian Lembaga (data live).',
          row,
        );
      } catch {
        // Riwayat gagal tercatat — perubahan tetap berlaku.
      }
    }
    for (const row of deactivatedRows) {
      try {
        await writeBeneficiaryHistory(
          'diperbarui',
          row,
          inst.nama,
          req.user?.id,
          'Dinonaktifkan lewat Ubah Rincian Lembaga (data live).',
          { status: { dari: 'aktif', ke: 'non_aktif' } },
        );
      } catch {
        // Riwayat gagal tercatat — perubahan tetap berlaku.
      }
    }

    // Propagasi maju: arsip hari ini dan sesudahnya dihitung ulang dari
    // data live; arsip sebelumnya tidak disentuh.
    const updated = await refreshInstitutionFromDate(
      institutionId,
      today,
      req.user?.id,
    );
    res.json({ ok: true, total: next.total, detail: next, updated });
  }),
);

/**
 * Hitung ulang rincian SATU lembaga di DALAM satu laporan arsip dari
 * baris penerima AKTIF saat ini (detail lembaga + agregat laporan + log
 * audit). Mengembalikan null bila laporan itu tidak punya baris rincian
 * untuk lembaga tersebut (mis. lembaga baru yang belum ada saat laporan
 * dibuat). Satu-satunya tempat yang menulis ulang snapshot arsip dari
 * data live — dipakai endpoint refresh dan propagasi di bawah.
 */
async function refreshInstitutionInReport(reportRow, institutionId, userId) {
  const tanggal =
    reportRow.tanggal_str ??
    (reportRow.tanggal instanceof Date
      ? reportRow.tanggal.toISOString().slice(0, 10)
      : String(reportRow.tanggal).slice(0, 10));
  const before = await one(
    `SELECT d.*, i.nama AS institution_nama, i.tipe AS institution_tipe, i.jenjang AS institution_jenjang
     FROM daily_report_details d
     LEFT JOIN institutions i ON i.id = d.institution_id
     WHERE d.daily_report_id = $1 AND d.institution_id = $2`,
    [reportRow.id, institutionId],
  );
  if (!before) return null;

  const computed = await computeInstitutionDetailFromLive(institutionId);
  if (!computed) return null;
  const next = computed.detail;
  const jenjang = computed.jenjang;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const detailCols = [...DETAIL_KEYS, 'total'];
    const detailValues = [
      ...detailCols.map((key) => Number(next[key] || 0)),
      JSON.stringify(kategoriJsonFromDetail(next, jenjang)),
    ];
    const updated = await client.query(
      `UPDATE daily_report_details
       SET ${detailCols.map((c, i) => `${c} = $${i + 1}`).join(', ')},
           kategori_json = $${detailCols.length + 1}, updated_at = NOW()
       WHERE id = $${detailCols.length + 2} RETURNING *`,
      [...detailValues, before.id],
    );

    const { totals, kategoriJson, total: totalBaru } =
      await recomputeReportTotals(client, reportRow.id);
    const totalSebelum = Number(reportRow.total || 0);

    const reportCols = [...Object.keys(KATEGORI), 'total'];
    const reportValues = [...Object.keys(KATEGORI).map((key) => totals[key]), totalBaru];
    const saved = await client.query(
      `UPDATE daily_reports
       SET ${reportCols.map((c, i) => `${c} = $${i + 1}`).join(', ')},
           kategori_json = $${reportCols.length + 1}, updated_at = NOW()
       WHERE id = $${reportCols.length + 2} RETURNING *`,
      [...reportValues, JSON.stringify(kategoriJson), reportRow.id],
    );

    await client.query(
      `INSERT INTO audit_logs
        (user_id, tanggal_data, aksi, sumber, total_sebelum, total_sesudah, selisih, catatan, created_at, updated_at)
       VALUES ($1,$2,'update','manual',$3,$4,$5,$6,NOW(),NOW())`,
      [
        userId ?? null,
        tanggal,
        totalSebelum,
        totalBaru,
        totalBaru - totalSebelum,
        `Hitung ulang rincian ${before.institution_nama ?? 'lembaga'} pada laporan ${tanggal} dari data penerima aktif.`,
      ],
    );

    await client.query('COMMIT');
    const d = updated.rows[0];
    const rincian = {};
    for (const key of DETAIL_KEYS) rincian[key] = Number(d[key] || 0);
    rincian.total = Number(d.total || 0);
    return {
      report: saved.rows[0],
      detail: d,
      total: totalBaru,
      institution: {
        id: institutionId,
        nama: before.institution_nama ?? '-',
        tipe: before.institution_tipe ?? '-',
        jenjang: before.institution_jenjang ?? null,
        rincian,
        total: rincian.total,
      },
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * PROPAGASI LIVE → ARSIP — SEMANTIK TANGGAL BERLAKU (cutoff).
 *
 * Arsip tanggal D adalah catatan keadaan pada tanggal D. Perubahan data
 * LIVE yang berlaku mulai tanggal X hanya mengubah arsip dengan tanggal
 * >= X — arsip sebelum X TIDAK PERNAH disentuh, supaya riwayat tidak
 * ditulis ulang. Contoh nyata: 190 Kelas 3 SMK dinonaktifkan lewat
 * dialog arsip 24 Nov → arsip 24, 25, 26, 27 Nov ikut berubah
 * (599→409), tetapi arsip 23 Nov tetap 2357 karena pada 23 Nov mereka
 * masih aktif. Sebaliknya, bila SEMUA arsip mengikuti data live, arsip
 * 23 Nov akan ikut jatuh ke 1773 begitu posyandu dinonaktifkan — itu
 * salah, dan itu koreksi atas permintaan "data live berubah, arsip ikut
 * berubah" yang bila dibaca harfiah akan merusak arsip tanggal lama.
 *
 * Tanggal berlaku (X): tanggal dialog arsip bila perubahan dilakukan
 * dari dialog itu; hari ini bila dari halaman Daftar Penerima Manfaat,
 * impor, atau jadwal layanan.
 */
async function refreshInstitutionFromDate(institutionId, fromTanggal, userId) {
  const reports = await many(
    `SELECT *, to_char(tanggal,'YYYY-MM-DD') AS tanggal_str
     FROM daily_reports WHERE tanggal >= $1 ORDER BY tanggal`,
    [fromTanggal],
  );
  const updated = [];
  for (const reportRow of reports) {
    const result = await refreshInstitutionInReport(reportRow, institutionId, userId);
    if (result) {
      updated.push({
        tanggal: reportRow.tanggal_str,
        total: result.total,
      });
    }
  }
  return updated;
}

/* Hitung ulang rincian satu lembaga pada laporan tanggal tertentu dari
   baris penerima AKTIF saat ini — sekaligus ke semua laporan tersimpan
   mulai tanggal itu (propagasi maju), supaya perubahan yang berlaku
   tanggal tersebut tidak berhenti di satu tanggal saja. Dipakai setelah
   perubahan dari dialog arsip (nonaktifkan/aktifkan/ubah/hapus). */
app.post(
  '/api/daily-reports/:tanggal/institutions/:institution_id/refresh',
  auth,
  asyncRoute(async (req, res) => {
    const tanggal = String(req.params.tanggal || '').slice(0, 10);
    const institutionId = Number(req.params.institution_id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !Number.isInteger(institutionId)) {
      return res.status(400).json({ message: 'Tanggal atau lembaga tidak valid.' });
    }

    const reportRow = await one(
      `SELECT *, to_char(tanggal,'YYYY-MM-DD') AS tanggal_str FROM daily_reports WHERE tanggal = $1`,
      [tanggal],
    );
    if (!reportRow) {
      return res.status(404).json({ message: 'Laporan tidak ditemukan.' });
    }

    const first = await refreshInstitutionInReport(reportRow, institutionId, req.user?.id);
    if (!first) {
      return res
        .status(404)
        .json({ message: 'Rincian lembaga tidak ditemukan untuk laporan ini.' });
    }
    // Propagasi maju ke laporan-laporan sesudah tanggal ini (tanggal ini
    // sendiri sudah diperbarui di atas, jadi mulai dari hari berikutnya).
    const later = await refreshInstitutionFromDate(
      institutionId,
      addDaysStr(tanggal, 1),
      req.user?.id,
    );
    res.json({
      ...first,
      updated: [{ tanggal, total: first.total }, ...later],
    });
  }),
);

/* Propagasi perubahan LIVE (halaman Daftar Penerima Manfaat, impor) ke
   arsip: hitung ulang rincian lembaga-lembaga yang berubah di semua
   laporan tersimpan mulai tanggal berlaku (default hari ini). Arsip
   sebelum tanggal itu tidak disentuh. */
app.post('/api/daily-reports/refresh-live', auth, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const fromTanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(body.tanggal || ''))
    ? String(body.tanggal).slice(0, 10)
    : todayString();
  const ids = Array.isArray(body.institution_ids)
    ? [...new Set(body.institution_ids.map(Number).filter(Number.isInteger))]
    : [];
  if (ids.length === 0) {
    return res.status(422).json({ message: 'Tidak ada lembaga yang diperbarui.' });
  }
  if (ids.length > 100) {
    return res.status(422).json({ message: 'Terlalu banyak lembaga sekaligus.' });
  }
  const updated = [];
  for (const institutionId of ids) {
    const rows = await refreshInstitutionFromDate(institutionId, fromTanggal, req.user?.id);
    for (const row of rows) {
      updated.push({ institution_id: institutionId, ...row });
    }
  }
  res.json({ ok: true, fromTanggal, updated });
}));

/* ------------------------------------------------------------------ */
/* DATA PENERIMA MANFAAT (snapshot harian / arsip)                      */
/* ------------------------------------------------------------------ */

// 'cron' dipertahankan untuk baris lama yang tersimpan sebelum
// kanonikalisasi (lihat POST /api/daily-reports/save).
const SUMBER_LABEL = { manual: 'Manual', otomatis: 'Otomatis', cron: 'Otomatis' };

async function snapshotFromReport(report) {
  const details = await many(
    `SELECT d.*, i.nama AS institution_nama, i.tipe AS institution_tipe, i.jenjang AS institution_jenjang
     FROM daily_report_details d
     LEFT JOIN institutions i ON i.id = d.institution_id
     WHERE d.daily_report_id = $1
     ORDER BY i.tipe, i.urutan, i.nama`,
    [report.id],
  );

  const institusi = details.map((d) => {
    const rincian = {
      tk_paud: Number(d.tk_paud || 0),
      kelas_1: Number(d.kelas_1 || 0),
      kelas_2: Number(d.kelas_2 || 0),
      kelas_3: Number(d.kelas_3 || 0),
      kelas_4: Number(d.kelas_4 || 0),
      kelas_5: Number(d.kelas_5 || 0),
      kelas_6: Number(d.kelas_6 || 0),
      smk: Number(d.smk || 0),
      guru: Number(d.guru || 0),
      balita: Number(d.balita || 0),
      bumil: Number(d.bumil || 0),
      busui: Number(d.busui || 0),
      kader: Number(d.kader || 0),
      total: Number(d.total || 0),
    };
    return {
      id: Number(d.institution_id),
      nama: d.institution_nama ?? '-',
      tipe: d.institution_tipe ?? '-',
      jenjang: d.institution_jenjang ?? null,
      rincian,
      total: rincian.total,
    };
  });

  const totals = {};
  for (const key of Object.keys(KATEGORI)) totals[key] = Number(report[key] || 0);

  return {
    totals,
    total: Number(report.total || 0),
    kategori_json: report.kategori_json || {},
    institusi,
  };
}

app.get('/api/data-penerima-manfaat', auth, asyncRoute(async (req, res) => {
  const today = todayString();
  const tanggal = String(req.query.tanggal || today).slice(0, 10);
  const bulan = String(req.query.bulan || tanggal.slice(0, 7)).slice(0, 7);

  const [profile, gender, savedToday, monthRows] = await Promise.all([
    getCurrentProfile(),
    genderCounts(),
    one(
      `SELECT id, to_char(tanggal,'YYYY-MM-DD') AS tanggal, sumber, saved_at, total, catatan
       FROM daily_reports WHERE tanggal = $1 AND sumber = 'manual' LIMIT 1`,
      [today],
    ),
    many(
      `SELECT to_char(tanggal,'YYYY-MM-DD') AS tanggal FROM daily_reports
       WHERE to_char(tanggal,'YYYY-MM') = $1 ORDER BY tanggal`,
      [bulan],
    ),
  ]);

  const isToday = tanggal === today;
  let snapshot = null;
  let report = null;
  let fallbackDate = null;
  let noData = false;

  if (isToday) {
    snapshot = await buildSnapshot();
    report = await one(
      `SELECT id, to_char(tanggal,'YYYY-MM-DD') AS tanggal, sumber, saved_at, total, catatan
       FROM daily_reports WHERE tanggal = $1 LIMIT 1`,
      [today],
    );
  } else {
    report = await one(
      `SELECT id, to_char(tanggal,'YYYY-MM-DD') AS tanggal, sumber, saved_at, total, catatan, kategori_json
       FROM daily_reports WHERE tanggal = $1 LIMIT 1`,
      [tanggal],
    );

    if (!report) {
      const previous = await one(
        `SELECT id, to_char(tanggal,'YYYY-MM-DD') AS tanggal, sumber, saved_at, total, catatan, kategori_json
         FROM daily_reports WHERE tanggal < $1 ORDER BY tanggal DESC LIMIT 1`,
        [tanggal],
      );
      if (previous) {
        report = previous;
        fallbackDate = previous.tanggal;
      }
    }

    if (report) {
      snapshot = await snapshotFromReport(report);
    } else {
      noData = true;
      snapshot = {
        totals: Object.fromEntries(Object.keys(KATEGORI).map((key) => [key, 0])),
        total: 0,
        kategori_json: {},
        institusi: [],
      };
    }
  }

  res.json({
    profile,
    tanggal,
    bulan,
    isToday,
    noData,
    fallbackDate,
    savedToday: savedToday
      ? { ...savedToday, sumber_label: SUMBER_LABEL[savedToday.sumber] ?? savedToday.sumber }
      : null,
    report: report
      ? { ...report, sumber_label: SUMBER_LABEL[report.sumber] ?? report.sumber }
      : null,
    snapshot,
    gender: { laki: Number(gender.L || 0), perempuan: Number(gender.P || 0) },
    calendar: { bulan, dates: monthRows.map((row) => row.tanggal) },
  });
}));

/* ------------------------------------------------------------------ */
/* SERVICE SCHEDULES (Jadwal Libur Layanan)                             */
/* ------------------------------------------------------------------ */

const SERVICE_SCHEDULE_SELECT = `
  SELECT s.*, i.nama AS institution_nama, i.tipe AS institution_tipe
  FROM service_schedules s
  LEFT JOIN institutions i ON i.id = s.institution_id
`;

function scheduleReason(schedule) {
  return (
    'Libur Layanan: ' +
    (schedule.alasan ||
      (schedule.tipe === 'libur_penuh'
        ? 'Lembaga libur penuh'
        : 'Libur sebagian/kelas tertentu'))
  );
}

async function applySchedule(schedule, userId) {
  const institutionNama = await institutionName(schedule.institution_id);
  const params = [schedule.institution_id];
  // Baris Sampah tidak ikut dinonaktifkan libur: statusnya memang masih
  // 'aktif' di baris, tetapi datanya sudah tidak berlaku.
  let where = "institution_id = $1 AND status = 'aktif' AND deleted_at IS NULL";

  const kelasLibur = Array.isArray(schedule.kelas_libur) ? schedule.kelas_libur : [];
  if (schedule.tipe === 'libur_sebagian' && kelasLibur.length > 0) {
    params.push(kelasLibur.map(Number));
    where += ' AND kelas = ANY($2::int[])';
  }

  const affected = await many(`SELECT * FROM beneficiaries WHERE ${where}`, params);
  const reason = scheduleReason(schedule);

  for (const beneficiary of affected) {
    await query("UPDATE beneficiaries SET status = 'non_aktif', updated_at = NOW() WHERE id = $1", [
      beneficiary.id,
    ]);
    await writeBeneficiaryHistory(
      'dinonaktifkan',
      beneficiary,
      institutionNama,
      userId,
      reason,
      { status: { dari: 'aktif', ke: 'non_aktif' } },
    );
  }

  await query(
    `UPDATE service_schedules
     SET status = 'diproses', affected_beneficiary_ids = $2::json, processed_at = NOW(), updated_at = NOW()
     WHERE id = $1`,
    [schedule.id, JSON.stringify(affected.map((row) => row.id))],
  );

  // Perubahan status berlaku hari ini: arsip hari ini dan sesudahnya ikut
  // berubah, arsip sebelum hari ini tidak disentuh.
  if (affected.length > 0) {
    await refreshInstitutionFromDate(schedule.institution_id, todayString(), userId);
  }

  return affected.length;
}

async function restoreSchedule(schedule, userId) {
  const institutionNama = await institutionName(schedule.institution_id);
  const ids = Array.isArray(schedule.affected_beneficiary_ids)
    ? schedule.affected_beneficiary_ids.map(Number)
    : [];

  let restored = 0;
  if (ids.length > 0) {
    const rows = await many(
      "SELECT * FROM beneficiaries WHERE id = ANY($1::int[]) AND status = 'non_aktif' AND deleted_at IS NULL",
      [ids],
    );
    for (const beneficiary of rows) {
      await query("UPDATE beneficiaries SET status = 'aktif', updated_at = NOW() WHERE id = $1", [
        beneficiary.id,
      ]);
      await writeBeneficiaryHistory(
        'diaktifkan',
        beneficiary,
        institutionNama,
        userId,
        `Layanan aktif kembali setelah libur (${schedule.id}): ${schedule.alasan ?? 'Selesai libur'}`,
        { status: { dari: 'non_aktif', ke: 'aktif' } },
      );
      restored += 1;
    }
  }

  await query(
    `UPDATE service_schedules
     SET status = 'selesai', restored_at = NOW(), updated_at = NOW()
     WHERE id = $1`,
    [schedule.id],
  );

  // Penerima kembali aktif hari ini: arsip hari ini dan sesudahnya ikut
  // berubah, arsip sebelum hari ini tidak disentuh.
  if (restored > 0) {
    await refreshInstitutionFromDate(schedule.institution_id, todayString(), userId);
  }

  return restored;
}

async function processDueSchedules(userId) {
  const today = todayString();

  const due = await many(
    "SELECT * FROM service_schedules WHERE status = 'terjadwal' AND tanggal_libur <= $1::date",
    [today],
  );
  for (const schedule of due) await applySchedule(schedule, userId);

  const dueRestore = await many(
    "SELECT * FROM service_schedules WHERE status = 'diproses' AND tanggal_aktif <= $1::date",
    [today],
  );
  for (const schedule of dueRestore) await restoreSchedule(schedule, userId);
}

app.get('/api/service-schedules', auth, asyncRoute(async (req, res) => {
  await processDueSchedules(req.user?.id);

  const status = String(req.query.status || '').trim();
  const params = [];
  let where = '';
  if (status) {
    params.push(status);
    where = `WHERE s.status = $${params.length}`;
  }

  const data = await many(
    `${SERVICE_SCHEDULE_SELECT} ${where} ORDER BY s.tanggal_libur DESC, s.id DESC`,
    params,
  );
  res.json({ data });
}));

app.get('/api/service-schedules/options', auth, asyncRoute(async (_req, res) => {
  const institutions = await many(
    'SELECT id, nama, tipe, jenjang FROM institutions WHERE is_active = true ORDER BY tipe, urutan, nama',
  );
  res.json({ institutions, kelas: [1, 2, 3, 4, 5, 6] });
}));

app.post('/api/service-schedules', auth, asyncRoute(async (req, res) => {
  const body = req.body || {};
  if (!body.institution_id) return res.status(422).json({ message: 'Lembaga wajib dipilih.' });
  if (!['libur_penuh', 'libur_sebagian'].includes(body.tipe)) {
    return res.status(422).json({ message: 'Tipe libur tidak valid.' });
  }
  if (!body.tanggal_libur) return res.status(422).json({ message: 'Tanggal libur wajib diisi.' });
  if (!body.tanggal_aktif) return res.status(422).json({ message: 'Tanggal aktif kembali wajib diisi.' });

  const kelasLibur =
    body.tipe === 'libur_sebagian' && Array.isArray(body.kelas_libur)
      ? body.kelas_libur.map(String)
      : null;

  const row = await one(
    `INSERT INTO service_schedules
      (institution_id, tipe, tanggal_libur, tanggal_aktif, kelas_libur, alasan, status, created_by, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5::json,$6,'terjadwal',$7,NOW(),NOW()) RETURNING *`,
    [
      Number(body.institution_id),
      body.tipe,
      body.tanggal_libur,
      body.tanggal_aktif,
      kelasLibur ? JSON.stringify(kelasLibur) : null,
      clean(body.alasan),
      req.user?.id ?? null,
    ],
  );

  if (String(body.tanggal_libur) <= todayString()) {
    await applySchedule(row, req.user?.id);
  }

  const saved = await one(`${SERVICE_SCHEDULE_SELECT} WHERE s.id = $1`, [row.id]);
  res.status(201).json(saved);
}));

app.put('/api/service-schedules/:id', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const before = await one('SELECT * FROM service_schedules WHERE id = $1', [id]);
  if (!before) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });

  const body = req.body || {};
  if (body.tipe !== undefined && !['libur_penuh', 'libur_sebagian'].includes(body.tipe)) {
    return res.status(422).json({ message: 'Tipe libur tidak valid.' });
  }
  const kelasLibur =
    body.tipe === 'libur_sebagian' && Array.isArray(body.kelas_libur)
      ? JSON.stringify(body.kelas_libur.map(String))
      : null;

  await query(
    `UPDATE service_schedules SET
      institution_id = $2, tipe = $3, tanggal_libur = $4, tanggal_aktif = $5,
      kelas_libur = $6::json, alasan = $7, updated_at = NOW()
     WHERE id = $1`,
    [
      id,
      Number(body.institution_id ?? before.institution_id),
      body.tipe ?? before.tipe,
      body.tanggal_libur ?? before.tanggal_libur,
      body.tanggal_aktif ?? before.tanggal_aktif,
      kelasLibur,
      clean(body.alasan),
    ],
  );

  const updated = await one('SELECT * FROM service_schedules WHERE id = $1', [id]);
  if (updated.status === 'terjadwal' && String(updated.tanggal_libur).slice(0, 10) <= todayString()) {
    await applySchedule(updated, req.user?.id);
  }

  const saved = await one(`${SERVICE_SCHEDULE_SELECT} WHERE s.id = $1`, [id]);
  res.json(saved);
}));

app.delete('/api/service-schedules/:id', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const row = await one('SELECT * FROM service_schedules WHERE id = $1', [id]);
  if (!row) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });

  if (row.status === 'diproses') {
    return res.status(422).json({
      message: 'Jadwal sedang berlangsung. Aktifkan kembali penerima sebelum menghapus.',
    });
  }

  await query('DELETE FROM service_schedules WHERE id = $1', [id]);
  res.json({ ok: true });
}));

app.post('/api/service-schedules/:id/apply', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const row = await one('SELECT * FROM service_schedules WHERE id = $1', [id]);
  if (!row) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
  if (row.status !== 'terjadwal') {
    return res.status(422).json({ message: 'Hanya jadwal berstatus terjadwal yang bisa diterapkan.' });
  }

  const count = await applySchedule(row, req.user?.id);
  res.json({ ok: true, affected: count });
}));

app.post('/api/service-schedules/:id/restore', auth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const row = await one('SELECT * FROM service_schedules WHERE id = $1', [id]);
  if (!row) return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
  if (row.status !== 'diproses') {
    return res.status(422).json({ message: 'Hanya jadwal berstatus diproses yang bisa diaktifkan kembali.' });
  }

  const count = await restoreSchedule(row, req.user?.id);
  res.json({ ok: true, restored: count });
}));

/* ------------------------------------------------------------------ */
/* GIS + AUDIT                                                          */
/* ------------------------------------------------------------------ */

const JENJANG_LABEL = {
  tk_paud: 'TK / PAUD',
  sd: 'SD',
  smp: 'SMP',
  sma: 'SMA',
  smk: 'SMK',
  slb: 'SLB',
  lainnya: 'Lainnya',
};

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(a)) * R;
}

app.get('/api/gis', auth, asyncRoute(async (_req, res) => {
  const [profile, institutions] = await Promise.all([
    getCurrentProfile(),
    many(`
      SELECT i.id, i.nama, i.tipe, i.jenjang, i.alamat, i.latitude, i.longitude,
        (SELECT COUNT(*)::int FROM beneficiaries b WHERE b.institution_id = i.id AND b.status = 'aktif' AND b.deleted_at IS NULL) AS jumlah
      FROM institutions i
      WHERE i.is_active = true
      ORDER BY i.tipe, i.nama
    `),
  ]);

  const centerLat = profile?.latitude !== null && profile?.latitude !== undefined ? Number(profile.latitude) : null;
  const centerLng = profile?.longitude !== null && profile?.longitude !== undefined ? Number(profile.longitude) : null;

  const rows = institutions
    .map((row) => {
      const lat = row.latitude !== null ? Number(row.latitude) : null;
      const lng = row.longitude !== null ? Number(row.longitude) : null;
      const distance =
        lat !== null && lng !== null && centerLat !== null && centerLng !== null
          ? Math.round(haversineKm(centerLat, centerLng, lat, lng) * 100) / 100
          : null;
      return {
        ...row,
        latitude: lat,
        longitude: lng,
        jenjang_label: row.jenjang ? JENJANG_LABEL[row.jenjang] ?? row.jenjang : null,
        distance,
      };
    })
    .sort((a, b) => (a.distance ?? Number.MAX_SAFE_INTEGER) - (b.distance ?? Number.MAX_SAFE_INTEGER));

  const distances = rows.map((row) => row.distance).filter((value) => value !== null);
  res.json({
    profile,
    institutions: rows,
    stats: {
      totalInstitutions: rows.length,
      totalBeneficiaries: rows.reduce((sum, row) => sum + Number(row.jumlah ?? 0), 0),
      maxDistance: distances.length ? Math.max(...distances) : 0,
      avgDistance: distances.length
        ? Math.round((distances.reduce((a, b) => a + b, 0) / distances.length) * 100) / 100
        : 0,
    },
  });
}));

app.get('/api/audit-logs', auth, asyncRoute(async (req, res) => {
  const data = await many(
    `SELECT a.id, a.user_id, to_char(a.tanggal_data,'YYYY-MM-DD') AS tanggal_data,
       a.aksi, a.sumber, a.total_sebelum, a.total_sesudah, a.selisih,
       a.catatan, a.created_at, a.updated_at, u.name AS user_name
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 50`,
  );
  res.json({ data });
}));

/* ------------------------------------------------------------------ */
/* LAPORAN MINGGUAN                                                     */
/* ------------------------------------------------------------------ */

function parseDateOnly(value) {
  const [y, m, d] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function dateToStr(date) {
  return date.toISOString().slice(0, 10);
}

function addDaysStr(value, days) {
  const date = parseDateOnly(value);
  date.setUTCDate(date.getUTCDate() + days);
  return dateToStr(date);
}

function mondayOf(value) {
  const date = parseDateOnly(value);
  const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - dow);
  return dateToStr(date);
}

function hariName(value) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(parseDateOnly(value));
}

app.get('/api/laporan-mingguan', auth, asyncRoute(async (req, res) => {
  const today = todayString();
  const minggu = mondayOf(String(req.query.minggu || today).slice(0, 10));

  const days = [];
  for (let offset = 0; offset < 5; offset += 1) {
    const tanggal = addDaysStr(minggu, offset);
    const report = await one(
      'SELECT id, total, sumber FROM daily_reports WHERE tanggal = $1 LIMIT 1',
      [tanggal],
    );

    // Baris lama bisa tersimpan dengan sumber 'cron' — perlakukan sama
    // seperti 'otomatis' agar tidak tampil "Belum ada data".
    const sumberHari = report?.sumber === 'cron' ? 'otomatis' : report?.sumber;
    let status = 'Belum ada data';
    if (tanggal > today) status = 'Belum jatuh tempo';
    else if (sumberHari === 'manual') status = 'Sudah diupdate';
    else if (sumberHari === 'otomatis') status = 'Otomatis (carry-forward)';

    days.push({
      tanggal,
      hari: hariName(tanggal),
      status,
      sumber: sumberHari ?? null,
      total: report?.total ?? null,
      report_id: report?.id ?? null,
    });
  }

  const recent = await many(
    `SELECT id, to_char(tanggal,'YYYY-MM-DD') AS tanggal, total, sumber
     FROM daily_reports
     WHERE tanggal <= $1 ORDER BY tanggal DESC LIMIT 60`,
    [today],
  );

  const workdays = [];
  for (const row of recent) {
    const tanggal = String(row.tanggal).slice(0, 10);
    const dow = parseDateOnly(tanggal).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    workdays.push({
      tanggal,
      hari: hariName(tanggal),
      status: row.sumber === 'manual' ? 'Sudah diupdate' : 'Otomatis',
      sumber: row.sumber,
      total: row.total,
    });
    if (workdays.length >= 20) break;
  }

  for (let i = 0; i < workdays.length; i += 1) {
    workdays[i].perubahan =
      i + 1 < workdays.length ? workdays[i].total - workdays[i + 1].total : null;
  }

  const totals = days.map((day) => day.total).filter((value) => value !== null);
  res.json({
    minggu,
    akhirMinggu: addDaysStr(minggu, 4),
    days,
    workdays,
    sudahUpdate: days.filter((day) => day.sumber === 'manual').length,
    otomatis: days.filter((day) => day.sumber === 'otomatis').length,
    rataRata: totals.length
      ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length)
      : 0,
  });
}));

/* ------------------------------------------------------------------ */
/* RIWAYAT PERUBAHAN PENERIMA MANFAAT                                   */
/* ------------------------------------------------------------------ */

app.get('/api/beneficiary-history', auth, asyncRoute(async (req, res) => {
  const { page, limit, offset } = buildPagination(req);
  const params = [];
  const where = [];

  if (req.query.aksi) {
    params.push(String(req.query.aksi));
    where.push(`h.aksi = $${params.length}`);
  }
  if (req.query.kategori) {
    params.push(String(req.query.kategori));
    where.push(`h.kategori = $${params.length}`);
  }
  if (req.query.user_id) {
    params.push(Number(req.query.user_id));
    where.push(`h.user_id = $${params.length}`);
  }
  if (req.query.dari) {
    params.push(String(req.query.dari));
    where.push(`h.tanggal >= $${params.length}`);
  }
  if (req.query.sampai) {
    params.push(String(req.query.sampai));
    where.push(`h.tanggal <= $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await one(
    `SELECT COUNT(*)::int AS n FROM beneficiary_histories h ${whereSql}`,
    params,
  );

  const dataParams = [...params, limit, offset];
  const data = await many(
    `SELECT h.id, h.beneficiary_id, h.user_id, h.aksi, h.beneficiary_nama,
       h.institution_nama, h.kategori, to_char(h.tanggal,'YYYY-MM-DD') AS tanggal,
       h.hari, h.alasan, h.perubahan, h.created_at, h.updated_at,
       u.name AS user_name
     FROM beneficiary_histories h
     LEFT JOIN users u ON u.id = h.user_id
     ${whereSql}
     ORDER BY h.created_at DESC, h.id DESC
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams,
  );

  res.json({ data, total: totalRow?.n ?? 0, page, limit });
}));

/* ------------------------------------------------------------------ */
/* PENGGUNA (MANAJEMEN USER)                                            */
/* ------------------------------------------------------------------ */

const ROLE_MODEL = 'App\\Models\\User';

async function isAdminUser(userId) {
  const row = await one(
    `SELECT 1 FROM model_has_roles mhr
     JOIN roles r ON r.id = mhr.role_id
     WHERE mhr.model_id = $1 AND mhr.model_type = $2 AND r.name = 'admin'
     LIMIT 1`,
    [userId, ROLE_MODEL],
  );
  return Boolean(row);
}

async function requireAdmin(req, res, next) {
  try {
    if (!req.user?.id || !(await isAdminUser(req.user.id))) {
      return res.status(403).json({ message: 'Akses ditolak. Hanya admin yang diizinkan.' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

async function syncUserRoles(userId, roleNames) {
  await query(
    `DELETE FROM model_has_roles WHERE model_type = $1 AND model_id = $2`,
    [ROLE_MODEL, userId],
  );
  const names = Array.isArray(roleNames)
    ? roleNames.map(String).filter(Boolean)
    : [];
  if (names.length === 0) return;

  const roles = await many('SELECT id, name FROM roles WHERE name = ANY($1::text[])', [
    names,
  ]);
  for (const role of roles) {
    await query(
      `INSERT INTO model_has_roles (role_id, model_type, model_id) VALUES ($1, $2, $3)`,
      [role.id, ROLE_MODEL, userId],
    );
  }
}

async function userWithRoles(userId) {
  return one(
    `SELECT u.id, u.name, u.email, u.created_at,
       COALESCE(json_agg(r.name) FILTER (WHERE r.name IS NOT NULL), '[]'::json) AS roles
     FROM users u
     LEFT JOIN model_has_roles mhr ON mhr.model_id = u.id AND mhr.model_type = $1
     LEFT JOIN roles r ON r.id = mhr.role_id
     WHERE u.id = $2
     GROUP BY u.id`,
    [ROLE_MODEL, userId],
  );
}

app.get('/api/roles', auth, requireAdmin, asyncRoute(async (_req, res) => {
  const data = await many('SELECT id, name FROM roles ORDER BY id');
  res.json({ data });
}));

app.get('/api/users', auth, requireAdmin, asyncRoute(async (_req, res) => {
  const data = await many(
    `SELECT u.id, u.name, u.email, u.created_at,
       COALESCE(json_agg(r.name) FILTER (WHERE r.name IS NOT NULL), '[]'::json) AS roles
     FROM users u
     LEFT JOIN model_has_roles mhr ON mhr.model_id = u.id AND mhr.model_type = $1
     LEFT JOIN roles r ON r.id = mhr.role_id
     GROUP BY u.id
     ORDER BY u.name`,
    [ROLE_MODEL],
  );
  res.json({ data });
}));

app.post('/api/users', auth, requireAdmin, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const name = clean(body.name);
  const email = clean(body.email);
  const password = String(body.password || '');
  if (!name) return res.status(422).json({ message: 'Nama wajib diisi.' });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(422).json({ message: 'Email tidak valid.' });
  }
  if (String(name).length > 120 || String(email).length > 190) {
    return res.status(422).json({ message: 'Nama atau email terlalu panjang.' });
  }
  if (password.length < 6) {
    return res.status(422).json({ message: 'Kata sandi minimal 6 karakter.' });
  }
  if (password.length > 200) {
    return res.status(422).json({ message: 'Kata sandi terlalu panjang.' });
  }

  const exists = await one('SELECT id FROM users WHERE lower(email) = lower($1)', [
    email,
  ]);
  if (exists) return res.status(422).json({ message: 'Email sudah digunakan.' });

  const hash = bcrypt.hashSync(password, 10);
  const row = await one(
    `INSERT INTO users (name, email, password, created_at, updated_at)
     VALUES ($1, $2, $3, NOW(), NOW()) RETURNING id`,
    [name, email, hash],
  );
  await syncUserRoles(row.id, body.roles);
  res.status(201).json(await userWithRoles(row.id));
}));

app.put('/api/users/:id', auth, requireAdmin, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const before = await one('SELECT id FROM users WHERE id = $1', [id]);
  if (!before) return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });

  const body = req.body || {};
  const name = clean(body.name);
  const email = clean(body.email);
  if (!name) return res.status(422).json({ message: 'Nama wajib diisi.' });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(422).json({ message: 'Email tidak valid.' });
  }
  if (String(name).length > 120 || String(email).length > 190) {
    return res.status(422).json({ message: 'Nama atau email terlalu panjang.' });
  }

  const exists = await one(
    'SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2',
    [email, id],
  );
  if (exists) return res.status(422).json({ message: 'Email sudah digunakan.' });

  const password = String(body.password || '');
  if (password && password.length < 6) {
    return res.status(422).json({ message: 'Kata sandi minimal 6 karakter.' });
  }
  if (password.length > 200) {
    return res.status(422).json({ message: 'Kata sandi terlalu panjang.' });
  }

  if (
    id === Number(req.user?.id) &&
    Array.isArray(body.roles) &&
    !body.roles.includes('admin')
  ) {
    return res.status(422).json({ message: 'Tidak dapat mencabut peran admin akun sendiri.' });
  }
  if (password) {
    const hash = bcrypt.hashSync(password, 10);
    await query(
      'UPDATE users SET name = $2, email = $3, password = $4, updated_at = NOW() WHERE id = $1',
      [id, name, email, hash],
    );
  } else {
    await query(
      'UPDATE users SET name = $2, email = $3, updated_at = NOW() WHERE id = $1',
      [id, name, email],
    );
  }

  if (Array.isArray(body.roles)) await syncUserRoles(id, body.roles);
  res.json(await userWithRoles(id));
}));

app.delete('/api/users/:id', auth, requireAdmin, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (id === Number(req.user?.id)) {
    return res.status(422).json({ message: 'Tidak dapat menghapus akun sendiri.' });
  }
  await query(
    'DELETE FROM model_has_roles WHERE model_type = $1 AND model_id = $2',
    [ROLE_MODEL, id],
  );
  await query('DELETE FROM users WHERE id = $1', [id]);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ */
/* PROFIL SPPG                                                          */
/* ------------------------------------------------------------------ */

app.get('/api/sppg-profile', auth, asyncRoute(async (_req, res) => {
  res.json({ data: await getCurrentProfile() });
}));

app.put('/api/sppg-profile', auth, requireAdmin, asyncRoute(async (req, res) => {
  const profile = await getCurrentProfile();
  if (!profile) return res.status(404).json({ message: 'Profil SPPG belum ada.' });

  const fields = [
    'nama', 'alamat', 'kecamatan', 'kabupaten', 'provinsi',
    'telepon', 'email', 'kepala_sppg', 'logo', 'latitude', 'longitude',
  ];
  const values = fields.map((field) =>
    req.body && Object.hasOwn(req.body, field)
      ? clean(req.body[field])
      : profile[field] ?? null,
  );

  const row = await one(
    `UPDATE sppg_profiles SET
       nama = $1, alamat = $2, kecamatan = $3, kabupaten = $4, provinsi = $5,
       telepon = $6, email = $7, kepala_sppg = $8, logo = $9,
       latitude = $10, longitude = $11, updated_at = NOW()
     WHERE id = $12 RETURNING *`,
    [...values, profile.id],
  );
  res.json(row);
}));

/* ------------------------------------------------------------------ */
/* IMPOR & EKSPOR (CSV)                                                 */
/* ------------------------------------------------------------------ */

function parseCsv(text) {
  const source = String(text)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < source.length) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (char === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    field += char;
    i += 1;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => String(value).trim() !== ''));
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Pesan impor yang jelas bila satu baris bentrok dengan data yang sudah
// ada: pesan mentah Postgres (bahasa Inggris, menyebut nama constraint
// dan tabel) tidak boleh sampai ke pengguna. Dipakai kedua endpoint
// impor di catch per baris — tanpa ini, NIK yang sama dengan baris
// Sampah tampil sebagai "duplicate key value violates unique
// constraint ..." padahal maksudnya: pulihkan dari Sampah.
function importRowErrorMessage(err) {
  if (err?.code === '23505') {
    if (err?.constraint === 'beneficiaries_nik_unique') {
      return 'NIK sudah ada di database (mungkin di Sampah — pulihkan dari Sampah bila orang yang sama).';
    }
    return 'Data sudah ada (duplikat).';
  }
  if (err?.code === '23503') return 'Data terkait tidak ditemukan.';
  if (err?.code === '23514') return 'Nilai tidak sesuai format yang diizinkan database.';
  if (err?.code === '22P02') return 'Format data tidak valid.';
  return err?.message || 'Terjadi kesalahan.';
}

function toCsv(headers, rows) {
  return `\uFEFF${[headers, ...rows]
    .map((cells) => cells.map(csvCell).join(','))
    .join('\r\n')}`;
}

function sendCsv(res, filename, headers, rows) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${filename}"`,
  );
  res.send(toCsv(headers, rows));
}

function normKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[/\-\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function textOf(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeAlias(value, aliases) {
  const key = normKey(value);
  if (!key) return null;
  for (const [canonical, variants] of Object.entries(aliases)) {
    if (key === canonical || variants.includes(key)) return canonical;
  }
  return null;
}

const BENEF_HEADER_ALIASES = {
  nama_lembaga: ['nama_lembaga', 'lembaga', 'sekolah', 'posyandu', 'nama_sekolah', 'nama_posyandu'],
  nama: ['nama', 'nama_penerima', 'nama_lengkap'],
  nik: ['nik'],
  nisn: ['nisn'],
  jenis_kelamin: ['jenis_kelamin', 'jk', 'l_p', 'gender'],
  kategori: ['kategori', 'kelompok'],
  kelas: ['kelas', 'tingkat'],
  status: ['status', 'status_aktif'],
  bulan: ['bulan', 'bulan_data'],
  tahun: ['tahun', 'tahun_data'],
  keterangan: ['keterangan', 'catatan'],
};

const INST_HEADER_ALIASES = {
  nama: ['nama', 'nama_lembaga', 'lembaga', 'sekolah', 'posyandu'],
  tipe: ['tipe', 'jenis', 'jenis_lembaga', 'type'],
  jenjang: ['jenjang', 'tingkat', 'jenjang_pendidikan'],
  alamat: ['alamat', 'address'],
  penanggung_jawab: ['penanggung_jawab', 'penanggungjawab', 'pj', 'nama_pj'],
  telepon: ['telepon', 'telp', 'no_hp', 'hp', 'phone', 'kontak'],
  urutan: ['urutan', 'no_urut', 'nomor_urut', 'sort'],
  is_active: ['is_active', 'aktif', 'status', 'status_aktif'],
  category_id: ['kategori_lembaga', 'kategori', 'kode_kategori'],
};

const BENEF_KATEGORI_ALIASES = {
  tk_paud: ['tk_paud', 'tkpaud', 'tk', 'paud'],
  sd: ['sd', 'sekolah_dasar', 'sd_1_3', 'sd_4_6'],
  smp: ['smp', 'smp_sederajat', 'menengah_pertama'],
  sma: ['sma', 'sma_sederajat', 'menengah_atas'],
  smk: ['smk'],
  guru: ['guru', 'pendidik', 'teacher'],
  balita: ['balita', 'anak'],
  bumil: ['bumil', 'ibu_hamil', 'hamil'],
  busui: ['busui', 'ibu_menyusui', 'menyusui'],
  kader: ['kader'],
};

const BENEF_STATUS_ALIASES = {
  aktif: ['aktif', 'active', '1', 'ya', 'yes'],
  non_aktif: ['non_aktif', 'nonaktif', 'tidak_aktif', 'non_active', '0', 'tidak', 'no'],
  pindah: ['pindah', 'pindah_keluar', 'keluar', 'mutasi'],
  lulus: ['lulus', 'lulus_sekolah', 'graduated'],
};

const BENEF_JK_ALIASES = {
  L: ['l', 'laki_laki', 'lakilaki', 'pria', 'male', 'm'],
  P: ['p', 'perempuan', 'wanita', 'female', 'f'],
};

const INST_TIPE_ALIASES = {
  sekolah: ['sekolah', 'school', 'pendidikan', 'sd', 'tk', 'paud', 'smk'],
  posyandu: ['posyandu', 'posyandu_balita', 'kesehatan'],
};

const INST_JENJANG_ALIASES = {
  tk_paud: ['tk_paud', 'tk', 'paud', 'tkpaud'],
  sd: ['sd', 'sekolah_dasar', 'sd_1_3', 'sd_4_6'],
  smp: ['smp', 'smp_sederajat', 'menengah_pertama'],
  sma: ['sma', 'sma_sederajat', 'menengah_atas'],
  smk: ['smk', 'smk_sederajat', 'menengah_kejuruan'],
  slb: ['slb', 'sekolah_luar_biasa'],
  lainnya: ['lainnya', 'other', 'lain'],
};

const INST_STATUS_ALIASES = {
  aktif: ['aktif', 'active', '1', 'ya', 'yes', 'y'],
  non_aktif: ['non_aktif', 'nonaktif', 'tidak_aktif', 'non_active', '0', 'tidak', 'no', 'n'],
};

function rowsToObjects(rows) {
  const headerCells = rows[0] || [];
  const headers = headerCells.map((cell) => normKey(cell));
  const objects = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    const object = { __baris: index + 1 };
    headers.forEach((header, column) => {
      if (header) object[header] = row[column];
    });
    objects.push(object);
  }
  return { headers, objects };
}

function mapRow(row, aliases) {
  const mapped = {};
  for (const [canonical, variants] of Object.entries(aliases)) {
    mapped[canonical] = null;
    for (const variant of variants) {
      if (row[variant] !== undefined && row[variant] !== null && row[variant] !== '') {
        mapped[canonical] = row[variant];
        break;
      }
    }
  }
  return mapped;
}

function ensureHeaders(headers, required, aliases) {
  const missing = required.filter((canonical) => {
    return !aliases[canonical].some((alias) => headers.includes(alias));
  });
  if (missing.length) {
    throw new Error(
      `Kolom wajib tidak ditemukan: ${missing.join(', ')}. Gunakan template impor yang disediakan.`,
    );
  }
}

function digitsValue(value, length, label) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).replace(/\s+/g, '').replace(/^'/, '');
  if (text === '') return null;
  if (!/^\d+$/.test(text)) {
    throw new Error(`${label} harus berupa angka.`);
  }
  if (text.length !== length) {
    throw new Error(`${label} harus ${length} digit, ditemukan ${text.length} digit.`);
  }
  return text;
}

function intInRange(value, min, max, label, fallback) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return fallback;
  }
  if (!/^-?\d+$/.test(String(value).trim())) {
    throw new Error(`${label} harus berupa angka.`);
  }
  const number = parseInt(String(value).trim(), 10);
  if (number < min || number > max) {
    throw new Error(`${label} harus antara ${min} dan ${max}.`);
  }
  return number;
}

function normalizeKelas(value, kategori) {
  const raw = String(value ?? '').trim();
  if (!['sd', 'smp', 'sma', 'smk'].includes(kategori)) return null;
  if (raw === '') throw new Error(`Kelas wajib diisi untuk kategori ${kategori}.`);

  let normalized = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(KELAS|KLS)/, '');
  const roman = { X: 10, XI: 11, XII: 12 };
  let number = roman[normalized] ?? (/^\d+$/.test(normalized) ? parseInt(normalized, 10) : null);
  if (number === null) {
    throw new Error(`Kelas '${raw}' tidak dikenal.`);
  }
  if (kategori === 'sd') {
    if (number < 1 || number > 6) throw new Error('Kelas SD harus 1 sampai 6.');
    return number;
  }
  if (kategori === 'smp') {
    if (number < 7 || number > 9) throw new Error('Kelas SMP harus 7 sampai 9.');
    return number;
  }
  if ([1, 2, 3].includes(number)) number += 9;
  if (![10, 11, 12].includes(number)) {
    throw new Error('Kelas SMA/SMK harus 10-12 (atau 1-3 / X-XII).');
  }
  return number;
}

async function findExistingBeneficiary(institutionId, nama, kategori, kelas, nik, nisn) {
  // Baris Sampah tidak menghalangi impor ulang orang yang sama: yang di
  // Sampah tetap tersimpan di sana, baris baru dibuat terpisah. (NIK
  // tetap unik di database, jadi impor dengan NIK yang sama dengan baris
  // Sampah akan ditolak database sebagai duplikat — pulihkan dari Sampah
  // bila yang dimaksud memang orang yang sama.)
  if (nik) {
    const found = await one('SELECT id FROM beneficiaries WHERE nik = $1 AND deleted_at IS NULL LIMIT 1', [nik]);
    if (found) return found;
  }
  if (nisn) {
    const found = await one('SELECT id FROM beneficiaries WHERE nisn = $1 AND deleted_at IS NULL LIMIT 1', [nisn]);
    if (found) return found;
  }
  const params = [institutionId, nama.toLowerCase(), kategori];
  let sql = `SELECT id FROM beneficiaries
    WHERE institution_id = $1 AND lower(nama) = $2 AND kategori = $3 AND deleted_at IS NULL`;
  if (kelas !== null) {
    params.push(kelas);
    sql += ` AND kelas = $${params.length}`;
  } else {
    sql += ' AND kelas IS NULL';
  }
  return one(sql, params);
}

app.post('/api/import/beneficiaries', auth, requireAdmin, asyncRoute(async (req, res) => {
  const csv = String(req.body?.csv || '');
  const filename = clean(req.body?.filename) || 'CSV';
  const rows = parseCsv(csv);
  if (rows.length < 2) {
    return res.status(422).json({ message: 'File tidak memiliki baris data.' });
  }

  const { headers, objects } = rowsToObjects(rows);
  try {
    ensureHeaders(headers, ['nama_lembaga', 'nama', 'kategori', 'jenis_kelamin'], BENEF_HEADER_ALIASES);
  } catch (err) {
    return res.status(422).json({ message: err.message });
  }

  const [institutions, categories] = await Promise.all([
    many('SELECT id, nama FROM institutions'),
    many("SELECT kode FROM categories WHERE jenis = 'penerima' AND is_active = true"),
  ]);
  const institutionMap = new Map(
    institutions.map((row) => [normKey(row.nama), row]),
  );
  const validKategori = new Set(categories.map((row) => row.kode));

  const result = { dibuat: 0, duplikat: 0, gagal: 0, total: objects.length, errors: [] };
  // Lembaga yang mendapat baris baru — dipakai klien untuk propagasi
  // arsip (refresh-live) supaya arsip hari ini dan sesudahnya ikut
  // berubah setelah impor.
  const affectedInstitutions = new Set();

  for (const row of objects) {
    try {
      const values = mapRow(row, BENEF_HEADER_ALIASES);
      const institutionName = textOf(values.nama_lembaga);
      if (!institutionName) throw new Error('Kolom nama_lembaga wajib diisi.');

      const institution = institutionMap.get(normKey(institutionName));
      if (!institution) {
        throw new Error(`Lembaga '${institutionName}' tidak ditemukan.`);
      }

      const nama = textOf(values.nama);
      if (!nama) throw new Error('Kolom nama wajib diisi.');

      const kategori = normalizeAlias(values.kategori, BENEF_KATEGORI_ALIASES);
      if (!kategori || !validKategori.has(kategori)) {
        throw new Error(`Kategori '${textOf(values.kategori)}' tidak dikenal atau tidak aktif.`);
      }

      const jenisKelamin = normalizeAlias(values.jenis_kelamin, BENEF_JK_ALIASES);
      if (!jenisKelamin) throw new Error('Jenis kelamin harus L atau P.');

      const status =
        normalizeAlias(values.status ?? 'aktif', BENEF_STATUS_ALIASES) || 'aktif';
      const kelas = normalizeKelas(values.kelas, kategori);
      const nik = digitsValue(values.nik, 16, 'NIK');
      const nisn = digitsValue(values.nisn, 10, 'NISN');
      const now = new Date();
      const bulan = intInRange(values.bulan, 1, 12, 'Bulan', now.getMonth() + 1);
      const tahun = intInRange(values.tahun, 2000, 2100, 'Tahun', now.getFullYear());
      const keterangan = textOf(values.keterangan) || null;

      const existing = await findExistingBeneficiary(
        institution.id, nama, kategori, kelas, nik, nisn,
      );
      if (existing) {
        result.duplikat += 1;
        continue;
      }

      const payload = [
        institution.id, nama, nik, nisn, jenisKelamin, kategori, kelas, null,
        status, bulan, tahun, keterangan,
      ];
      const created = await one(
        `INSERT INTO beneficiaries (${BENEF_FIELDS.join(', ')}, created_at, updated_at)
         VALUES (${BENEF_FIELDS.map((_, i) => `$${i + 1}`).join(', ')}, NOW(), NOW())
         RETURNING *`,
        payload,
      );
      await writeBeneficiaryHistory(
        'dibuat', created, institution.nama, req.user?.id,
        `Impor penerima manfaat dari file "${filename}".`, created,
      );
      affectedInstitutions.add(institution.id);
      result.dibuat += 1;
    } catch (err) {
      result.gagal += 1;
      if (result.errors.length < 200) {
        result.errors.push({ baris: Number(row.__baris) || 0, pesan: importRowErrorMessage(err) });
      }
    }
  }

  res.json({ ...result, institutions: [...affectedInstitutions] });
}));

app.post('/api/import/institutions', auth, requireAdmin, asyncRoute(async (req, res) => {
  const csv = String(req.body?.csv || '');
  const rows = parseCsv(csv);
  if (rows.length < 2) {
    return res.status(422).json({ message: 'File tidak memiliki baris data.' });
  }

  const { headers, objects } = rowsToObjects(rows);
  try {
    ensureHeaders(headers, ['nama', 'tipe'], INST_HEADER_ALIASES);
  } catch (err) {
    return res.status(422).json({ message: err.message });
  }

  const [existing, jenjangCats, allCats] = await Promise.all([
    many('SELECT id, nama FROM institutions'),
    many("SELECT kode, nama FROM categories WHERE jenis = 'jenjang' AND is_active = true"),
    many('SELECT id, kode, nama FROM categories'),
  ]);
  const existingMap = new Map(existing.map((row) => [normKey(row.nama), row]));
  const maxRow = await one('SELECT COALESCE(MAX(urutan), 0)::int AS max FROM institutions');
  let nextUrutan = Number(maxRow?.max ?? 0) + 1;

  const jenjangMap = new Map();
  for (const cat of jenjangCats) {
    jenjangMap.set(normKey(cat.kode), cat.kode);
    jenjangMap.set(normKey(cat.nama), cat.kode);
  }

  const result = { dibuat: 0, duplikat: 0, gagal: 0, total: objects.length, errors: [] };

  for (const row of objects) {
    try {
      const values = mapRow(row, INST_HEADER_ALIASES);
      const nama = textOf(values.nama);
      if (!nama) throw new Error('Kolom nama wajib diisi.');

      const tipe = normalizeAlias(values.tipe, INST_TIPE_ALIASES);
      if (!tipe) throw new Error("Tipe lembaga harus 'sekolah' atau 'posyandu'.");

      let jenjang = null;
      const jenjangText = textOf(values.jenjang);
      if (jenjangText) {
        jenjang =
          jenjangMap.get(normKey(jenjangText)) ||
          normalizeAlias(jenjangText, INST_JENJANG_ALIASES);
        if (!jenjang) throw new Error(`Jenjang '${jenjangText}' tidak dikenal.`);
      }

      let isActive = true;
      const activeText = textOf(values.is_active);
      if (activeText) {
        isActive = normalizeAlias(activeText, INST_STATUS_ALIASES) === 'aktif';
      }

      let categoryId = null;
      const categoryText = textOf(values.category_id);
      if (categoryText) {
        const match = allCats.find(
          (cat) =>
            normKey(cat.kode) === normKey(categoryText) ||
            normKey(cat.nama) === normKey(categoryText),
        );
        categoryId = match?.id ?? null;
      }

      const urutan = intInRange(values.urutan, 0, 65535, 'Urutan', null);

      if (existingMap.has(normKey(nama))) {
        result.duplikat += 1;
        continue;
      }

      const created = await one(
        `INSERT INTO institutions
          (nama, tipe, jenjang, category_id, alamat, penanggung_jawab, telepon,
           urutan, is_active, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),NOW()) RETURNING *`,
        [
          nama, tipe, jenjang, categoryId,
          textOf(values.alamat) || null,
          textOf(values.penanggung_jawab) || null,
          textOf(values.telepon) || null,
          urutan ?? nextUrutan,
          isActive,
        ],
      );
      existingMap.set(normKey(created.nama), created);
      nextUrutan += 1;
      result.dibuat += 1;
    } catch (err) {
      result.gagal += 1;
      if (result.errors.length < 200) {
        result.errors.push({ baris: Number(row.__baris) || 0, pesan: importRowErrorMessage(err) });
      }
    }
  }

  res.json(result);
}));

app.get('/api/template/beneficiaries', auth, (_req, res) => {
  sendCsv(
    res,
    'template-impor-penerima-manfaat.csv',
    ['nama_lembaga', 'nama', 'nik', 'nisn', 'jenis_kelamin', 'kategori', 'kelas', 'status', 'bulan', 'tahun', 'keterangan'],
    [[
      'SDN 1 Samarang', 'Contoh Siswa Berhasil Diimpor', '3200000000000001',
      '0012345678', 'L', 'sd', '5', 'aktif', new Date().getMonth() + 1,
      new Date().getFullYear(),
      'Contoh baris data yang valid. Hapus atau sesuaikan sebelum impor.',
    ]],
  );
});

app.get('/api/template/institutions', auth, (_req, res) => {
  sendCsv(
    res,
    'template-impor-lembaga.csv',
    ['nama', 'tipe', 'jenjang', 'alamat', 'penanggung_jawab', 'telepon', 'urutan', 'is_active'],
    [[
      'SDN Contoh Baru', 'sekolah', 'sd', 'Jalan Contoh Raya No. 1, Samarang',
      'Kepala Sekolah Contoh, S.Pd.', '081234567890', '100', 'aktif',
    ]],
  );
});

app.get('/api/export/beneficiaries', auth, requireAdmin, asyncRoute(async (_req, res) => {
  const rows = await many(
    `SELECT b.*, i.nama AS institution_nama
     FROM beneficiaries b
     LEFT JOIN institutions i ON i.id = b.institution_id
     WHERE b.deleted_at IS NULL
     ORDER BY i.tipe, i.urutan, b.kategori, b.kelas, b.nama`,
  );
  sendCsv(
    res,
    `data-penerima-manfaat-${todayString().replace(/-/g, '')}.csv`,
    ['nama_lembaga', 'nama', 'nik', 'nisn', 'jenis_kelamin', 'kategori', 'kelas', 'status', 'bulan', 'tahun', 'keterangan'],
    rows.map((row) => [
      row.institution_nama ?? '', row.nama ?? '', row.nik ?? '', row.nisn ?? '',
      row.jenis_kelamin ?? '', row.kategori ?? '', row.kelas ?? '',
      row.status ?? '', row.bulan ?? '', row.tahun ?? '', row.keterangan ?? '',
    ]),
  );
}));

app.get('/api/export/institutions', auth, requireAdmin, asyncRoute(async (_req, res) => {
  const rows = await many(
    `SELECT nama, tipe, jenjang, alamat, penanggung_jawab, telepon, urutan, is_active
     FROM institutions ORDER BY tipe, urutan, nama`,
  );
  sendCsv(
    res,
    `data-lembaga-${todayString().replace(/-/g, '')}.csv`,
    ['nama', 'tipe', 'jenjang', 'alamat', 'penanggung_jawab', 'telepon', 'urutan', 'is_active'],
    rows.map((row) => [
      row.nama, row.tipe, row.jenjang ?? '', row.alamat ?? '',
      row.penanggung_jawab ?? '', row.telepon ?? '', row.urutan,
      row.is_active ? 'aktif' : 'non_aktif',
    ]),
  );
}));

app.get('/api/export/daily-reports', auth, requireAdmin, asyncRoute(async (_req, res) => {
  const rows = await many(
    `SELECT dr.id, to_char(dr.tanggal,'YYYY-MM-DD') AS tanggal, dr.tk_paud,
       dr.sd_1_3, dr.sd_4_6, dr.smk, dr.guru, dr.balita, dr.bumil, dr.busui,
       dr.kader, dr.total, dr.sumber, dr.saved_at, dr.catatan,
       u.name AS saved_by_name
     FROM daily_reports dr
     LEFT JOIN users u ON u.id = dr.saved_by
     ORDER BY dr.tanggal`,
  );
  sendCsv(
    res,
    `riwayat-harian-${todayString().replace(/-/g, '')}.csv`,
    [
      'tanggal', 'hari', 'tk_paud', 'sd_1_3', 'sd_4_6', 'smk', 'guru',
      'balita', 'bumil', 'busui', 'kader', 'total', 'sumber',
      'disimpan_oleh', 'disimpan_pada', 'catatan',
    ],
    rows.map((row) => {
      const tanggal = String(row.tanggal).slice(0, 10);
      return [
        tanggal, hariName(tanggal), row.tk_paud, row.sd_1_3, row.sd_4_6,
        row.smk, row.guru, row.balita, row.bumil, row.busui, row.kader,
        row.total, SUMBER_LABEL[row.sumber] ?? row.sumber,
        row.saved_by_name ?? 'Sistem',
        row.saved_at ? new Date(row.saved_at).toISOString().slice(0, 19).replace('T', ' ') : '',
        row.catatan ?? '',
      ];
    }),
  );
}));

/* ------------------------------------------------------------------ */
/* MANUAL BOOK                                                          */
/* ------------------------------------------------------------------ */

app.get('/api/manual-book', auth, asyncRoute(async (_req, res) => {
  const [profile, penerima, aktif, lembaga, laporan, riwayat] = await Promise.all([
    getCurrentProfile(),
    one('SELECT COUNT(*)::int AS n FROM beneficiaries WHERE deleted_at IS NULL'),
    one("SELECT COUNT(*)::int AS n FROM beneficiaries WHERE status = 'aktif' AND deleted_at IS NULL"),
    one('SELECT COUNT(*)::int AS n FROM institutions'),
    one('SELECT COUNT(*)::int AS n FROM daily_reports'),
    one('SELECT COUNT(*)::int AS n FROM beneficiary_histories'),
  ]);
  res.json({
    profile,
    jumlahPenerima: penerima?.n ?? 0,
    jumlahPenerimaAktif: aktif?.n ?? 0,
    jumlahLembaga: lembaga?.n ?? 0,
    jumlahLaporan: laporan?.n ?? 0,
    jumlahRiwayat: riwayat?.n ?? 0,
  });
}));

/* ------------------------------------------------------------------ */

app.use((err, _req, res, _next) => {
  console.error('[api]', err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Ukuran data terlalu besar.' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ message: 'Format JSON tidak valid.' });
  }
  if (err.code === '23503') return res.status(400).json({ message: 'Data masih digunakan oleh data lain.' });
  if (err.code === '23505') return res.status(400).json({ message: 'Data sudah ada (duplikat).' });
  if (err.code === '23514') return res.status(400).json({ message: 'Nilai tidak sesuai format yang diizinkan database.' });
  if (err.code === '22P02') return res.status(400).json({ message: 'Format data tidak valid.' });
  return res.status(500).json({ message: 'Terjadi kesalahan pada server.' });
});

// Only listen when running locally (not on Vercel serverless)
if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`API SPPG berjalan di http://127.0.0.1:${PORT}`);
  });
}
