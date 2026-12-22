import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import env from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../../database/schema.sql');

let db = null;
let connected = false;

/**
 * Returns the reusable SQLite database instance (singleton).
 * Automatically creates parent directories, enables WAL + foreign keys, and applies schema.sql.
 */
export function getDb() {
  if (!db) {
    const dir = path.dirname(env.sqliteDbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    db = new Database(env.sqliteDbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');

    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);
    connected = true;
  }
  return db;
}

export function get(sql, params = []) {
  return getDb().prepare(sql).get(...params);
}

export function all(sql, params = []) {
  return getDb().prepare(sql).all(...params);
}

export function run(sql, params = []) {
  return getDb().prepare(sql).run(...params);
}

export function withTransaction(fn) {
  const tx = getDb().transaction(fn);
  return tx();
}

export async function connectDB() {
  try {
    const instance = getDb();
    instance.prepare('SELECT 1 AS ok').get();
    connected = true;
    console.log(`[SQLite] Connected to ${env.sqliteDbPath}`);
    return true;
  } catch (err) {
    connected = false;
    console.error('[SQLite] Connection error:', err.message);
    return false;
  }
}

export async function closeDB() {
  if (db) {
    db.close();
    db = null;
    connected = false;
  }
}

export function isDbConnected() {
  return connected && Boolean(db);
}
