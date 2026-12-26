'use strict';
const { Pool } = require('pg');

let pool = null;

function getPool() {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and point it at a Postgres database.');
  }
  const isLocal = /(^|@)(localhost|127\.0\.0\.1)/.test(connectionString);
  pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 3),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });
  return pool;
}

async function q(text, params = []) {
  const result = await getPool().query(text, params);
  return result;
}

module.exports = { getPool, q };
