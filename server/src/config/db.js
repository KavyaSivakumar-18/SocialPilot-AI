import pg from 'pg';
import env from './env.js';

const { Pool } = pg;

let pool = null;
let connected = false;

/**
 * Returns the reusable PostgreSQL connection pool (singleton).
 */
export function getPool() {
  if (!pool) {
    pool = new Pool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      max: env.db.max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
      ssl: env.db.ssl,
    });

    pool.on('error', (err) => {
      console.error('[PostgreSQL] Unexpected idle database connection error:', err.message);
      connected = false;
    });
  }
  return pool;
}

/**
 * Executes a parameterized PostgreSQL query ($1, $2, ...).
 * Example: const result = await query('SELECT * FROM users WHERE email = $1', [email]);
 */
export async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Runs a callback inside a PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 */
export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Tests the PostgreSQL Database connection on Backend startup.
 */
export async function connectDB() {
  try {
    const client = await getPool().connect();
    await client.query('SELECT NOW()');
    client.release();
    connected = true;
    console.log(
      `[PostgreSQL] Connected to ${env.db.host}:${env.db.port}/${env.db.database}`
    );
    return true;
  } catch (err) {
    connected = false;
    console.error('[PostgreSQL] Connection error:', err.message);
    console.error(
      '[PostgreSQL] Verify DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME in server/.env, and ensure PostgreSQL Database is running.'
    );
    return false;
  }
}

export async function closeDB() {
  if (pool) {
    await pool.end();
    pool = null;
    connected = false;
  }
}

export function isDbConnected() {
  return connected;
}
