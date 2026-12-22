import { query } from '../config/db.js';
import { toIsoOrNull } from '../utils/dbHelpers.js';

export function mapMediaAsset(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    postId: row.post_id,
    type: row.type,
    url: row.url,
    filename: row.filename,
    mimeType: row.mime_type || '',
    size: Number(row.size || 0),
    prompt: row.prompt || '',
    aspectRatio: row.aspect_ratio || '1:1',
    source: row.source || 'uploaded',
    provider: row.provider || '',
    createdAt: toIsoOrNull(row.created_at),
  };
}

export async function listByUser(userId, type = null) {
  if (type === 'image' || type === 'video') {
    const { rows } = await query(
      'SELECT * FROM media_assets WHERE user_id = $1 AND type = $2 ORDER BY created_at DESC',
      [userId, type]
    );
    return rows.map(mapMediaAsset);
  }
  const { rows } = await query(
    'SELECT * FROM media_assets WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return rows.map(mapMediaAsset);
}

export async function findByIdAndUser(id, userId) {
  const { rows } = await query(
    'SELECT * FROM media_assets WHERE id = $1 AND user_id = $2 LIMIT 1',
    [id, userId]
  );
  return mapMediaAsset(rows[0]);
}

export async function createMediaAsset(data) {
  const { rows } = await query(
    `INSERT INTO media_assets (
      user_id, post_id, type, url, filename, mime_type, size, prompt, aspect_ratio, source, provider
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *`,
    [
      data.userId,
      data.postId || null,
      data.type,
      data.url,
      data.filename,
      data.mimeType || '',
      Number(data.size || 0),
      data.prompt || '',
      data.aspectRatio || '1:1',
      data.source || 'uploaded',
      data.provider || '',
    ]
  );
  return mapMediaAsset(rows[0]);
}

export async function assignToPost(id, userId, postId) {
  const { rows } = await query(
    `UPDATE media_assets SET post_id = $1
     WHERE id = $2 AND user_id = $3
     RETURNING *`,
    [postId, id, userId]
  );
  return mapMediaAsset(rows[0]);
}

export async function deleteMediaAsset(id, userId) {
  const { rows } = await query(
    'DELETE FROM media_assets WHERE id = $1 AND user_id = $2 RETURNING *',
    [id, userId]
  );
  return mapMediaAsset(rows[0]);
}
