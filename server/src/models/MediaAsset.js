import { all, get } from '../config/db.js';
import { nowIso, toIsoOrNull } from '../utils/dbHelpers.js';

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
    return all(
      'SELECT * FROM media_assets WHERE user_id = ? AND type = ? ORDER BY created_at DESC',
      [Number(userId), type]
    ).map(mapMediaAsset);
  }
  return all('SELECT * FROM media_assets WHERE user_id = ? ORDER BY created_at DESC', [
    Number(userId),
  ]).map(mapMediaAsset);
}

export async function findByIdAndUser(id, userId) {
  return mapMediaAsset(
    get('SELECT * FROM media_assets WHERE id = ? AND user_id = ? LIMIT 1', [
      Number(id),
      Number(userId),
    ])
  );
}

export async function createMediaAsset(data) {
  const now = nowIso();
  const row = get(
    `INSERT INTO media_assets (
      user_id, post_id, type, url, filename, mime_type, size, prompt, aspect_ratio, source, provider, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING *`,
    [
      Number(data.userId),
      data.postId ? Number(data.postId) : null,
      data.type,
      data.url,
      data.filename,
      data.mimeType || '',
      Number(data.size || 0),
      data.prompt || '',
      data.aspectRatio || '1:1',
      data.source || 'uploaded',
      data.provider || '',
      now,
      now,
    ]
  );
  return mapMediaAsset(row);
}

export async function assignToPost(id, userId, postId) {
  const row = get(
    `UPDATE media_assets SET post_id = ?, updated_at = ?
     WHERE id = ? AND user_id = ?
     RETURNING *`,
    [Number(postId), nowIso(), Number(id), Number(userId)]
  );
  return mapMediaAsset(row);
}

export async function deleteMediaAsset(id, userId) {
  const row = get('DELETE FROM media_assets WHERE id = ? AND user_id = ? RETURNING *', [
    Number(id),
    Number(userId),
  ]);
  return mapMediaAsset(row);
}
