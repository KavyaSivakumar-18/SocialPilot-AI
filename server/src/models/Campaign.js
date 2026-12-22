import { query } from '../config/db.js';
import { parseJson, toIsoOrNull, toPgTimestamp } from '../utils/dbHelpers.js';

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
  const { rows } = await query(
    'SELECT * FROM campaigns WHERE user_id = $1 ORDER BY created_at DESC',
    [userId]
  );
  return rows.map(mapCampaign);
}

export async function findById(id) {
  const { rows } = await query('SELECT * FROM campaigns WHERE id = $1 LIMIT 1', [id]);
  return mapCampaign(rows[0]);
}

export async function createCampaign(data) {
  const { rows } = await query(
    `INSERT INTO campaigns (
      user_id, campaign_name, brand_name, industry, topic, target_audience,
      language, tone, content_type, platforms, total_posts, posts_per_day,
      publishing_times, start_date, end_date, timezone, status, is_demo
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10::jsonb, $11, $12,
      $13::jsonb, $14, $15, $16, $17, $18
    ) RETURNING *`,
    [
      data.userId,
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
      toPgTimestamp(data.startDate),
      toPgTimestamp(data.endDate),
      data.timezone || 'UTC',
      data.status || 'Draft',
      Boolean(data.isDemo),
    ]
  );
  return mapCampaign(rows[0]);
}

export async function updateStatus(id, userId, status) {
  const { rows } = await query(
    `UPDATE campaigns SET status = $1 WHERE id = $2 AND user_id = $3 RETURNING *`,
    [status, id, userId]
  );
  return mapCampaign(rows[0]);
}

export async function updateSchedule(
  id,
  userId,
  { startDate, endDate, postsPerDay, publishingTimes, timezone, status }
) {
  await query(
    `UPDATE campaigns
     SET start_date = $1,
         end_date = $2,
         posts_per_day = $3,
         publishing_times = $4::jsonb,
         timezone = $5,
         status = $6
     WHERE id = $7 AND user_id = $8`,
    [
      toPgTimestamp(startDate),
      toPgTimestamp(endDate),
      Number(postsPerDay || 3),
      JSON.stringify(publishingTimes || ['09:00', '13:00', '18:00']),
      timezone || 'UTC',
      status || 'Scheduled',
      id,
      userId,
    ]
  );
}

export async function deleteCampaign(id, userId) {
  const result = await query('DELETE FROM campaigns WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rowCount > 0;
}
