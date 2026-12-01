import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const client = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_DATABASE,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSLMODE === 'require' ? { rejectUnauthorized: false } : undefined,
});

await client.connect();
const { rows: tables } = await client.query(`
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  ORDER BY table_name
`);

const backup = { created_at: new Date().toISOString(), database: process.env.DB_DATABASE, tables: {} };
for (const { table_name } of tables) {
  const result = await client.query(`SELECT * FROM public."${table_name}"`);
  backup.tables[table_name] = {
    columns: result.fields.map((f) => f.name),
    row_count: result.rows.length,
    rows: result.rows,
  };
  console.log(`${table_name}: ${result.rows.length}`);
}

const dir = path.join(process.cwd(), 'backups');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = path.join(dir, `supabase-backup-${stamp}.json`);
fs.writeFileSync(file, JSON.stringify(backup, null, 1), 'utf8');
console.log('BACKUP_FILE', file);
await client.end();
