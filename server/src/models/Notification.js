import { query } from '../config/db.js';
import { parseJson, toIsoOrNull } from '../utils/dbHelpers.js';

export function mapNotification(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title || 'Notification',
    message: row.message,
    type: row.type || 'info',
    category: row.category || 'system',
    read: Boolean(row.is_read),
    metadata: parseJson(row.metadata, {}),
    createdAt: toIsoOrNull(row.created_at),
  };
}

export async function createNotification({
  userId,
  title = 'Notification',
  message,
  type = 'info',
  category = 'system',
  metadata = {},
}) {
  const { rows } = await query(
    `INSERT INTO notifications (user_id, title, message, type, category, is_read, metadata)
     VALUES ($1, $2, $3, $4, $5, FALSE, $6::jsonb)
     RETURNING *`,
    [userId, title, message, type, category, JSON.stringify(metadata || {})]
  );
  return mapNotification(rows[0]);
}

export async function listByUser(userId, limit = 50) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  const { rows } = await query(
    'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
    [userId, safeLimit]
  );
  return rows.map(mapNotification);
}

export async function countUnread(userId) {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
    [userId]
  );
  return Number(rows[0]?.count || 0);
}

export async function markAllRead(userId) {
  await query(
    'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
    [userId]
  );
}

export async function markRead(id, userId) {
  await query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [
    id,
    userId,
  ]);
}

export async function deleteNotification(id, userId) {
  await query('DELETE FROM notifications WHERE id = $1 AND user_id = $2', [id, userId]);
}
