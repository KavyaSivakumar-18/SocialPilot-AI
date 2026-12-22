import { all, get, run } from '../config/db.js';
import { nowIso, parseJson, toIsoOrNull } from '../utils/dbHelpers.js';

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
  const now = nowIso();
  const row = get(
    `INSERT INTO notifications (user_id, title, message, type, category, is_read, metadata, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
     RETURNING *`,
    [Number(userId), title, message, type, category, JSON.stringify(metadata || {}), now, now]
  );
  return mapNotification(row);
}

export async function listByUser(userId, limit = 50) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  return all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?', [
    Number(userId),
    safeLimit,
  ]).map(mapNotification);
}

export async function countUnread(userId) {
  const row = get(
    'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0',
    [Number(userId)]
  );
  return Number(row?.count || 0);
}

export async function markAllRead(userId) {
  run('UPDATE notifications SET is_read = 1, updated_at = ? WHERE user_id = ? AND is_read = 0', [
    nowIso(),
    Number(userId),
  ]);
}

export async function markRead(id, userId) {
  run('UPDATE notifications SET is_read = 1, updated_at = ? WHERE id = ? AND user_id = ?', [
    nowIso(),
    Number(id),
    Number(userId),
  ]);
}

export async function deleteNotification(id, userId) {
  run('DELETE FROM notifications WHERE id = ? AND user_id = ?', [Number(id), Number(userId)]);
}
