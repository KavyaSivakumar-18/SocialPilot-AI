import { all, get, run } from '../config/db.js';
import { nowIso, parseJson, toIsoOrNull, toSqlTimestamp } from '../utils/dbHelpers.js';

export function mapCampaign(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    campaignName: row.campaign_name,
    brandName: row.brand_name || '',
    industry: row.industry || '',
    topic: row.topic || '',
    targetAudience: row.target_audience || '',
    language: row.language || 'English',
    tone: row.tone || 'Professional',
    contentType: row.content_type || 'Promotional posts',
    platforms: parseJson(row.platforms, ['instagram', 'facebook']),
    totalPosts: Number(row.total_posts || 0),
    postsPerDay: Number(row.posts_per_day || 3),
    publishingTimes: parseJson(row.publishing_times, ['09:00', '13:00', '18:00']),
    startDate: toIsoOrNull(row.start_date),
    endDate: toIsoOrNull(row.end_date),
    timezone: row.timezone || 'UTC',
    status: row.status,
    isDemo: Boolean(row.is_demo),
    createdAt: toIsoOrNull(row.created_at),
    updatedAt: toIsoOrNull(row.updated_at),
  };
}

export async function listByUser(userId) {
  return all('SELECT * FROM campaigns WHERE user_id = ? ORDER BY created_at DESC', [
    Number(userId),
  ]).map(mapCampaign);
}

export async function findById(id) {
  return mapCampaign(get('SELECT * FROM campaigns WHERE id = ? LIMIT 1', [Number(id)]));
}

export async function createCampaign(data) {
  const now = nowIso();
  const row = get(
    `INSERT INTO campaigns (
      user_id, campaign_name, brand_name, industry, topic, target_audience,
      language, tone, content_type, platforms, total_posts, posts_per_day,
      publishing_times, start_date, end_date, timezone, status, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING *`,
    [
      Number(data.userId),
      data.campaignName,
      data.brandName || '',
      data.industry || '',
      data.topic || '',
      data.targetAudience || '',
      data.language || 'English',
      data.tone || 'Professional',
      data.contentType || 'Promotional posts',
      JSON.stringify(data.platforms || ['instagram', 'facebook']),
      Number(data.totalPosts || 0),
      Number(data.postsPerDay || 3),
      JSON.stringify(data.publishingTimes || ['09:00', '13:00', '18:00']),
      toSqlTimestamp(data.startDate),
      toSqlTimestamp(data.endDate),
      data.timezone || 'UTC',
      data.status || 'Draft',
      data.isDemo ? 1 : 0,
      now,
      now,
    ]
  );
  return mapCampaign(row);
}

export async function updateStatus(id, userId, status) {
  const row = get(
    `UPDATE campaigns SET status = ?, updated_at = ?
     WHERE id = ? AND user_id = ?
     RETURNING *`,
    [status, nowIso(), Number(id), Number(userId)]
  );
  return mapCampaign(row);
}

export async function updateSchedule(
  id,
  userId,
  { startDate, endDate, postsPerDay, publishingTimes, timezone, status }
) {
  run(
    `UPDATE campaigns
     SET start_date = ?,
         end_date = ?,
         posts_per_day = ?,
         publishing_times = ?,
         timezone = ?,
         status = ?,
         updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      toSqlTimestamp(startDate),
      toSqlTimestamp(endDate),
      Number(postsPerDay || 3),
      JSON.stringify(publishingTimes || ['09:00', '13:00', '18:00']),
      timezone || 'UTC',
      status || 'Scheduled',
      nowIso(),
      Number(id),
      Number(userId),
    ]
  );
}

export async function deleteCampaign(id, userId) {
  const result = run('DELETE FROM campaigns WHERE id = ? AND user_id = ?', [
    Number(id),
    Number(userId),
  ]);
  return result.changes > 0;
}
