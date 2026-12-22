import { query } from '../config/db.js';
import { toIsoOrNull, toPgTimestamp } from '../utils/dbHelpers.js';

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
  const { rows } = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
  return mapUser(rows[0]);
}

export async function findByEmail(email, { includeSecrets = false } = {}) {
  const { rows } = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [
    String(email).toLowerCase().trim(),
  ]);
  return mapUser(rows[0], { includeSecrets });
}

export async function findByResetToken(hashedToken) {
  const { rows } = await query(
    `SELECT * FROM users
     WHERE reset_password_token = $1 AND reset_password_expires > NOW()
     LIMIT 1`,
    [hashedToken]
  );
  return mapUser(rows[0], { includeSecrets: true });
}

export async function createUser({ name, email, password, defaultTimezone = 'UTC', demoMode = true }) {
  const { rows } = await query(
    `INSERT INTO users (name, email, password, default_timezone, demo_mode)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name.trim(), email.toLowerCase().trim(), password, defaultTimezone, Boolean(demoMode)]
  );
  return mapUser(rows[0]);
}

export async function updateProfile(id, { name, defaultTimezone, demoMode }) {
  const sets = [];
  const params = [];
  if (name !== undefined) {
    params.push(name.trim());
    sets.push(`name = $${params.length}`);
  }
  if (defaultTimezone !== undefined) {
    params.push(defaultTimezone);
    sets.push(`default_timezone = $${params.length}`);
  }
  if (demoMode !== undefined) {
    params.push(Boolean(demoMode));
    sets.push(`demo_mode = $${params.length}`);
  }
  if (sets.length === 0) return findById(id);
  params.push(id);
  const { rows } = await query(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  );
  return mapUser(rows[0]);
}

export async function setResetToken(id, hashedToken, expiresAt) {
  await query(
    `UPDATE users SET reset_password_token = $1, reset_password_expires = $2 WHERE id = $3`,
    [hashedToken, toPgTimestamp(expiresAt), id]
  );
}

export async function updatePasswordAndClearReset(id, hashedPassword) {
  await query(
    `UPDATE users
     SET password = $1, reset_password_token = NULL, reset_password_expires = NULL
     WHERE id = $2`,
    [hashedPassword, id]
  );
}
