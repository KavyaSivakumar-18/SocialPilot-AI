import { query } from '../config/db.js';
import { parseJson, toIsoOrNull } from '../utils/dbHelpers.js';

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
  const { rows } = await query(
    `INSERT INTO publishing_history (
      user_id, post_id, platform, status, platform_post_id, response, error
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
    RETURNING *`,
    [userId, postId, platform, status, platformPostId, JSON.stringify(response || {}), error]
  );
  return mapHistoryRow(rows[0]);
}

export async function listByUser(userId, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const { rows } = await query(
    'SELECT * FROM publishing_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
    [userId, safeLimit]
  );
  return rows.map(mapHistoryRow);
}
