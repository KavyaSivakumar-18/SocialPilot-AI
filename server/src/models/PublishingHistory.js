import { all, get } from '../config/db.js';
import { nowIso, parseJson, toIsoOrNull } from '../utils/dbHelpers.js';

export function mapHistoryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    postId: row.post_id,
    platform: row.platform,
    status: row.status,
    platformPostId: row.platform_post_id || '',
    response: parseJson(row.response, {}),
    error: row.error || '',
    publishedAt: toIsoOrNull(row.published_at),
    createdAt: toIsoOrNull(row.created_at),
  };
}

export async function recordHistory({
  userId,
  postId,
  platform,
  status,
  platformPostId = '',
  response = {},
  error = '',
}) {
  const now = nowIso();
  const row = get(
    `INSERT INTO publishing_history (
      user_id, post_id, platform, status, platform_post_id, response, error, published_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING *`,
    [
      Number(userId),
      Number(postId),
      platform,
      status,
      platformPostId,
      JSON.stringify(response || {}),
      error,
      now,
      now,
    ]
  );
  return mapHistoryRow(row);
}

export async function listByUser(userId, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  return all(
    'SELECT * FROM publishing_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [Number(userId), safeLimit]
  ).map(mapHistoryRow);
}
