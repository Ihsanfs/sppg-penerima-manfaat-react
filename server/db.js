import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  // Supabase pooler (IPv4) — host langsung db.<ref>.supabase.co hanya IPv6
  // sehingga tidak bisa diakses dari Vercel serverless.
  // Port 6543 = transaction mode: koneksi server dilepas setelah tiap
  // transaksi, dirancang untuk serverless. Session mode (5432) mengikat
  // satu koneksi server per klien dan putus saat function Vercel membeku
  // (penyebab error intermiten "Terjadi kesalahan pada server").
  // Aman di sini: tanpa prepared statement bernama, SET sesi,
  // LISTEN/NOTIFY, atau advisory lock; transaksi eksplisit (BEGIN/COMMIT)
  // tetap mengunci satu koneksi server selama transaksi berjalan.
  host: process.env.DB_HOST || 'aws-1-ap-southeast-1.pooler.supabase.com',
  port: Number(process.env.DB_PORT || 6543),
  database: process.env.DB_DATABASE || 'postgres',
  user: process.env.DB_USERNAME || 'postgres.mxuxyvqkowabydsscgth',
  password: process.env.DB_PASSWORD || 'Malasiro@12',
  ssl: process.env.DB_SSLMODE === 'require' ? { rejectUnauthorized: false } : undefined,
  max: process.env.VERCEL === '1' ? 1 : 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 20000,
});

pool.on('error', (err) => {
  console.error('[pg] idle client error:', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function one(text, params = []) {
  const result = await pool.query(text, params);
  return result.rows[0] ?? null;
}

export async function many(text, params = []) {
  const result = await pool.query(text, params);
  return result.rows;
}
