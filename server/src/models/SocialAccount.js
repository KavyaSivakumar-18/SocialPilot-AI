import { query } from '../config/db.js';
import { parseJson, toIsoOrNull, toPgTimestamp } from '../utils/dbHelpers.js';

export function mapSocialAccount(row, { includeToken = false } = {}) {
  if (!row) return null;
  const account = {
    id: row.id,
    userId: row.user_id,
    platform: row.platform,
    accountId: row.account_id,
    accountName: row.account_name,
    username: row.username || '',
    pageId: row.page_id || '',
    pageName: row.page_name || '',
    profilePicture: row.profile_picture || '',
    accountType: row.account_type || 'BUSINESS',
    tokenExpiresAt: toIsoOrNull(row.token_expires_at),
    isActive: Boolean(row.is_active),
    isDemo: Boolean(row.is_demo),
    metadata: parseJson(row.metadata, {}),
    createdAt: toIsoOrNull(row.created_at),
    updatedAt: toIsoOrNull(row.updated_at),
  };
  if (includeToken) {
    account.encryptedAccessToken = row.encrypted_access_token;
  }
  return account;
}

export async function listByUser(userId) {
  const { rows } = await query(
    'SELECT * FROM social_accounts WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return rows.map((r) => mapSocialAccount(r));
}

export async function countActiveByUser(userId) {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS count FROM social_accounts WHERE user_id = $1 AND is_active = TRUE',
    [userId]
  );
  return Number(rows[0]?.count || 0);
}

export async function findActiveForPlatform(userId, platform, { includeToken = false } = {}) {
  const { rows } = await query(
    `SELECT * FROM social_accounts
     WHERE user_id = $1 AND platform = $2 AND is_active = TRUE
     ORDER BY is_demo ASC, updated_at DESC
     LIMIT 1`,
    [userId, platform]
  );
  return mapSocialAccount(rows[0], { includeToken });
}

export async function listActiveLiveByUser(userId) {
  const { rows } = await query(
    `SELECT * FROM social_accounts
     WHERE user_id = $1 AND is_active = TRUE AND is_demo = FALSE`,
    [userId]
  );
  return rows.map((r) => mapSocialAccount(r, { includeToken: true }));
}

export async function upsertAccount(data) {
  await query(
    `INSERT INTO social_accounts (
      user_id, platform, account_id, account_name, username,
      page_id, page_name, profile_picture, account_type,
      encrypted_access_token, token_expires_at, is_active, is_demo, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)
    ON CONFLICT (user_id, platform, account_id) DO UPDATE SET
      account_name = EXCLUDED.account_name,
      username = EXCLUDED.username,
      page_id = EXCLUDED.page_id,
      page_name = EXCLUDED.page_name,
      profile_picture = EXCLUDED.profile_picture,
      account_type = EXCLUDED.account_type,
      encrypted_access_token = EXCLUDED.encrypted_access_token,
      token_expires_at = EXCLUDED.token_expires_at,
      is_active = EXCLUDED.is_active,
      is_demo = EXCLUDED.is_demo,
      metadata = EXCLUDED.metadata`,
    [
      data.userId,
      data.platform,
      data.accountId,
      data.accountName,
      data.username || '',
      data.pageId || '',
      data.pageName || '',
      data.profilePicture || '',
      data.accountType || 'BUSINESS',
      data.encryptedAccessToken,
      toPgTimestamp(data.tokenExpiresAt),
      data.isActive !== false,
      Boolean(data.isDemo),
      JSON.stringify(data.metadata || {}),
    ]
  );
}

export async function updateActive(id, userId, isActive) {
  const { rows } = await query(
    `UPDATE social_accounts SET is_active = $1
     WHERE id = $2 AND user_id = $3
     RETURNING *`,
    [Boolean(isActive), id, userId]
  );
  return mapSocialAccount(rows[0]);
}

export async function deleteAccount(id, userId) {
  const result = await query(
    'DELETE FROM social_accounts WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return result.rowCount > 0;
}
