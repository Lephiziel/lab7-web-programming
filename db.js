'use strict';
const { Pool } = require('pg');
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL ||
    'postgres://postgres:postgres@127.0.0.1:5547/lab7'
});
async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Prevent two server instances from running migrations concurrently.
    await client.query('SELECT pg_advisory_xact_lock(70123)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const dir = path.join(__dirname, 'migrations');
    const files = (await fs.readdir(dir)).filter(f => /^\d+.*\.sql$/.test(f)).sort();
    for (const version of files) {
      const exists = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
      if (exists.rowCount) continue;
      await client.query(await fs.readFile(path.join(dir, version), 'utf8'));
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [version]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
module.exports = { pool, migrate };
