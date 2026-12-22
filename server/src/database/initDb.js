import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import env from '../config/env.js';

const { Client } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../../database/schema.sql');

/**
 * Ensures the `socialpilot_ai` database exists (connecting via the `postgres` maintenance DB),
 * then executes server/database/schema.sql to create all 8 tables, indexes, and triggers.
 */
export async function initializeDatabase() {
  const safeDbName = String(env.db.database || 'socialpilot_ai').replace(/[^a-zA-Z0-9_]/g, '');
  if (!safeDbName) {
    throw new Error('Invalid DB_NAME in server/.env.');
  }

  // Step 1: Connect to default `postgres` database to create `socialpilot_ai` if missing
  const adminClient = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: 'postgres',
    ssl: env.db.ssl,
  });

  await adminClient.connect();
  try {
    const check = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      safeDbName,
    ]);
    if (check.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${safeDbName}"`);
      console.log(`[PostgreSQL] Created database "${safeDbName}".`);
    } else {
      console.log(`[PostgreSQL] Database "${safeDbName}" already exists.`);
    }
  } finally {
    await adminClient.end();
  }

  // Step 2: Connect to `socialpilot_ai` and execute schema.sql
  const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  const dbClient = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: safeDbName,
    ssl: env.db.ssl,
  });

  await dbClient.connect();
  try {
    await dbClient.query(sql);
    console.log(`[PostgreSQL] Schema applied cleanly to "${safeDbName}".`);
  } finally {
    await dbClient.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  initializeDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[PostgreSQL] Failed to initialize database:', err.message);
      process.exit(1);
    });
}
