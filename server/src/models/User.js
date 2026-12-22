import { get, run } from '../config/db.js';
import { nowIso, toIsoOrNull, toSqlTimestamp } from '../utils/dbHelpers.js';

export function mapUser(row, { includeSecrets = false } = {}) {
  if (!row) return null;
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    defaultTimezone: row.default_timezone || 'UTC',
    demoMode: Boolean(row.demo_mode),
    createdAt: toIsoOrNull(row.created_at),
    updatedAt: toIsoOrNull(row.updated_at),
  };
  if (includeSecrets) {
    user.password = row.password;
    user.resetPasswordToken = row.reset_password_token;
    user.resetPasswordExpires = toIsoOrNull(row.reset_password_expires);
  }
  return user;
}

export async function findById(id) {
  return mapUser(get('SELECT * FROM users WHERE id = ? LIMIT 1', [Number(id)]));
}

export async function findByEmail(email, { includeSecrets = false } = {}) {
  const row = get('SELECT * FROM users WHERE email = ? LIMIT 1', [
    String(email).toLowerCase().trim(),
  ]);
  return mapUser(row, { includeSecrets });
}

export async function findByResetToken(hashedToken) {
  const row = get(
    `SELECT * FROM users
     WHERE reset_password_token = ? AND reset_password_expires > ?
     LIMIT 1`,
    [hashedToken, nowIso()]
  );
  return mapUser(row, { includeSecrets: true });
}

export async function createUser({ name, email, password, defaultTimezone = 'UTC', demoMode = true }) {
  const now = nowIso();
  const row = get(
    `INSERT INTO users (name, email, password, default_timezone, demo_mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     RETURNING *`,
    [name.trim(), email.toLowerCase().trim(), password, defaultTimezone, demoMode ? 1 : 0, now, now]
  );
  return mapUser(row);
}

export async function updateProfile(id, { name, defaultTimezone, demoMode }) {
  const sets = [];
  const params = [];
  if (name !== undefined) {
    sets.push('name = ?');
    params.push(name.trim());
  }
  if (defaultTimezone !== undefined) {
    sets.push('default_timezone = ?');
    params.push(defaultTimezone);
  }
  if (demoMode !== undefined) {
    sets.push('demo_mode = ?');
    params.push(demoMode ? 1 : 0);
  }
  if (sets.length === 0) return findById(id);
  sets.push('updated_at = ?');
  params.push(nowIso(), Number(id));
  const row = get(`UPDATE users SET ${sets.join(', ')} WHERE id = ? RETURNING *`, params);
  return mapUser(row);
}

export async function setResetToken(id, hashedToken, expiresAt) {
  run(
    `UPDATE users SET reset_password_token = ?, reset_password_expires = ?, updated_at = ? WHERE id = ?`,
    [hashedToken, toSqlTimestamp(expiresAt), nowIso(), Number(id)]
  );
}

export async function updatePasswordAndClearReset(id, hashedPassword) {
  run(
    `UPDATE users
     SET password = ?, reset_password_token = NULL, reset_password_expires = NULL, updated_at = ?
     WHERE id = ?`,
    [hashedPassword, nowIso(), Number(id)]
  );
}
