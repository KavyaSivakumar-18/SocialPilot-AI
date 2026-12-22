import { all, get, run } from '../config/db.js';
import { nowIso, parseJson, toIsoOrNull, toSqlTimestamp } from '../utils/dbHelpers.js';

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
  return all('SELECT * FROM social_accounts WHERE user_id = ? ORDER BY created_at DESC', [
    Number(userId),
  ]).map((r) => mapSocialAccount(r));
}

export async function countActiveByUser(userId) {
  const row = get(
    'SELECT COUNT(*) AS count FROM social_accounts WHERE user_id = ? AND is_active = 1',
    [Number(userId)]
  );
  return Number(row?.count || 0);
}

export async function findActiveForPlatform(userId, platform, { includeToken = false } = {}) {
  const row = get(
    `SELECT * FROM social_accounts
     WHERE user_id = ? AND platform = ? AND is_active = 1
     ORDER BY is_demo ASC, updated_at DESC
     LIMIT 1`,
    [Number(userId), platform]
  );
  return mapSocialAccount(row, { includeToken });
}

export async function listActiveLiveByUser(userId) {
  return all(
    `SELECT * FROM social_accounts
     WHERE user_id = ? AND is_active = 1 AND is_demo = 0`,
    [Number(userId)]
  ).map((r) => mapSocialAccount(r, { includeToken: true }));
}

export async function upsertAccount(data) {
  const now = nowIso();
  run(
    `INSERT INTO social_accounts (
      user_id, platform, account_id, account_name, username,
      page_id, page_name, profile_picture, account_type,
      encrypted_access_token, token_expires_at, is_active, is_demo, metadata, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, platform, account_id) DO UPDATE SET
      account_name = excluded.account_name,
      username = excluded.username,
      page_id = excluded.page_id,
      page_name = excluded.page_name,
      profile_picture = excluded.profile_picture,
      account_type = excluded.account_type,
      encrypted_access_token = excluded.encrypted_access_token,
      token_expires_at = excluded.token_expires_at,
      is_active = excluded.is_active,
      is_demo = excluded.is_demo,
      metadata = excluded.metadata,
      updated_at = excluded.updated_at`,
    [
      Number(data.userId),
      data.platform,
      data.accountId,
      data.accountName,
      data.username || '',
      data.pageId || '',
      data.pageName || '',
      data.profilePicture || '',
      data.accountType || 'BUSINESS',
      data.encryptedAccessToken,
      toSqlTimestamp(data.tokenExpiresAt),
      data.isActive === false ? 0 : 1,
      data.isDemo ? 1 : 0,
      JSON.stringify(data.metadata || {}),
      now,
      now,
    ]
  );
}

export async function updateActive(id, userId, isActive) {
  const row = get(
    `UPDATE social_accounts SET is_active = ?, updated_at = ?
     WHERE id = ? AND user_id = ?
     RETURNING *`,
    [isActive ? 1 : 0, nowIso(), Number(id), Number(userId)]
  );
  return mapSocialAccount(row);
}

export async function deleteAccount(id, userId) {
  const result = run('DELETE FROM social_accounts WHERE id = ? AND user_id = ?', [
    Number(id),
    Number(userId),
  ]);
  return result.changes > 0;
}
