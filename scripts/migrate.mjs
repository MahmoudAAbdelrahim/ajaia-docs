import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { loadEnv, projectRoot } from './env.mjs';

loadEnv();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set. Add it to .env (see .env.example).');
  process.exit(1);
}

const sql = readFileSync(path.join(projectRoot, 'db', 'schema.sql'), 'utf8');
const client = new Client({ connectionString, ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false } });

try {
  await client.connect();
  await client.query(sql);
  const { rows } = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name");
  console.log('Schema applied. Tables:', rows.map((row) => row.table_name).join(', '));
} catch (error) {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
