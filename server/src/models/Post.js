import { query, withTransaction } from '../config/db.js';
import { parseJson, toIsoOrNull, toPgTimestamp } from '../utils/dbHelpers.js';

export const POST_STATUSES = [
  'Draft',
  'Generated',
  'Pending Approval',
  'Approved',
  'Scheduled',
  'Publishing',
  'Published',
  'Failed',
  'Cancelled',
];

export function mapPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    campaignId: row.campaign_id,
    title: row.title || '',
    caption: row.caption || '',
    description: row.description || '',
    hashtags: parseJson(row.hashtags, []),
    callToAction: row.call_to_action || '',
    imagePrompt: row.image_prompt || '',
    videoPrompt: row.video_prompt || '',
    contentType: row.content_type || 'Promotional posts',
    language: row.language || 'English',
    tone: row.tone || 'Professional',
    mediaUrl: row.media_url || '',
    mediaType: row.media_type || 'none',
    platforms: parseJson(row.platforms, ['instagram', 'facebook']),
    scheduledAt: toIsoOrNull(row.scheduled_at),
    timezone: row.timezone || 'UTC',
    status: row.status,
    approvedAt: toIsoOrNull(row.approved_at),
    publishedAt: toIsoOrNull(row.published_at),
    platformPostIds: parseJson(row.platform_post_ids, { instagram: '', facebook: '' }),
    platformResponses: parseJson(row.platform_responses, {}),
    errorMessage: row.error_message || '',
    retryCount: Number(row.retry_count || 0),
    nextRetryAt: toIsoOrNull(row.next_retry_at),
    lockedAt: toIsoOrNull(row.locked_at),
    isDemo: Boolean(row.is_demo),
    analytics: parseJson(row.analytics, {
      impressions: null,
      reach: null,
      likes: null,
      comments: null,
      shares: null,
      lastSyncedAt: null,
    }),
    createdAt: toIsoOrNull(row.created_at),
    updatedAt: toIsoOrNull(row.updated_at),
  };
}

export async function findById(id) {
  const { rows } = await query('SELECT * FROM posts WHERE id = $1 LIMIT 1', [id]);
  return mapPost(rows[0]);
}

export async function findByIdAndUser(id, userId) {
  const { rows } = await query('SELECT * FROM posts WHERE id = $1 AND user_id = $2 LIMIT 1', [
    id,
    userId,
  ]);
  return mapPost(rows[0]);
}

export async function listByUser(userId, filters = {}) {
  const where = ['user_id = $1'];
  const params = [userId];

  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  if (filters.platform) {
    params.push(filters.platform);
    where.push(`platforms @> jsonb_build_array($${params.length}::text)`);
  }
  if (filters.contentType) {
    params.push(filters.contentType);
    where.push(`content_type = $${params.length}`);
  }
  if (filters.campaignId) {
    params.push(Number(filters.campaignId));
    where.push(`campaign_id = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    const idx = params.length;
    where.push(`(title ILIKE $${idx} OR caption ILIKE $${idx} OR description ILIKE $${idx})`);
  }

  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 100));
  const page = Math.max(1, Number(filters.page) || 1);
  const offset = (page - 1) * limit;
  const whereSql = where.join(' AND ');

  const countRes = await query(`SELECT COUNT(*)::int AS total FROM posts WHERE ${whereSql}`, params);

  const dataParams = [...params, limit, offset];
  const { rows } = await query(
    `SELECT * FROM posts
     WHERE ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams
  );

  return {
    posts: rows.map(mapPost),
    total: Number(countRes.rows[0]?.total || 0),
    page,
    limit,
  };
}

export async function getRecentCaptions(userId, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const { rows } = await query(
    'SELECT caption FROM posts WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
    [userId, safeLimit]
  );
  return rows.map((r) => r.caption);
}

export async function insertManyPosts(items) {
  if (!items.length) return [];
  return withTransaction(async (client) => {
    const inserted = [];
    for (const item of items) {
      const { rows } = await client.query(
        `INSERT INTO posts (
          user_id, campaign_id, title, caption, description, hashtags, call_to_action,
          image_prompt, video_prompt, content_type, language, tone, media_url, media_type,
          platforms, scheduled_at, timezone, status, approved_at, platform_post_ids,
          platform_responses, error_message, is_demo, analytics
        ) VALUES (
          $1, $2, $3, $4, $5, $6::jsonb, $7,
          $8, $9, $10, $11, $12, $13, $14,
          $15::jsonb, $16, $17, $18, $19, $20::jsonb,
          $21::jsonb, $22, $23, $24::jsonb
        ) RETURNING *`,
        [
          item.userId,
          item.campaignId || null,
          item.title || '',
          item.caption,
          item.description || '',
          JSON.stringify(item.hashtags || []),
          item.callToAction || '',
          item.imagePrompt || '',
          item.videoPrompt || '',
          item.contentType || 'Promotional posts',
          item.language || 'English',
          item.tone || 'Professional',
          item.mediaUrl || '',
          item.mediaType || 'none',
          JSON.stringify(item.platforms || ['instagram', 'facebook']),
          toPgTimestamp(item.scheduledAt),
          item.timezone || 'UTC',
          item.status || 'Pending Approval',
          toPgTimestamp(item.approvedAt),
          JSON.stringify({ instagram: '', facebook: '' }),
          JSON.stringify({}),
          item.errorMessage || '',
          Boolean(item.isDemo),
          JSON.stringify({
            impressions: null,
            reach: null,
            likes: null,
            comments: null,
            shares: null,
            lastSyncedAt: null,
          }),
        ]
      );
      inserted.push(mapPost(rows[0]));
    }
    return inserted;
  });
}

export async function updatePost(id, userId, fields) {
  const columnMap = {
    title: ['title', null, (v) => v],
    caption: ['caption', null, (v) => v],
    description: ['description', null, (v) => v],
    hashtags: ['hashtags', '::jsonb', (v) => JSON.stringify(v || [])],
    callToAction: ['call_to_action', null, (v) => v],
    imagePrompt: ['image_prompt', null, (v) => v],
    videoPrompt: ['video_prompt', null, (v) => v],
    contentType: ['content_type', null, (v) => v],
    platforms: ['platforms', '::jsonb', (v) => JSON.stringify(v || [])],
    mediaUrl: ['media_url', null, (v) => v],
    mediaType: ['media_type', null, (v) => v],
    scheduledAt: ['scheduled_at', null, toPgTimestamp],
    timezone: ['timezone', null, (v) => v],
    status: ['status', null, (v) => v],
    approvedAt: ['approved_at', null, toPgTimestamp],
    publishedAt: ['published_at', null, toPgTimestamp],
    platformPostIds: ['platform_post_ids', '::jsonb', (v) => JSON.stringify(v || {})],
    platformResponses: ['platform_responses', '::jsonb', (v) => JSON.stringify(v || {})],
    errorMessage: ['error_message', null, (v) => v],
    retryCount: ['retry_count', null, (v) => Number(v || 0)],
    nextRetryAt: ['next_retry_at', null, toPgTimestamp],
    lockedAt: ['locked_at', null, toPgTimestamp],
    isDemo: ['is_demo', null, (v) => Boolean(v)],
    analytics: ['analytics', '::jsonb', (v) => JSON.stringify(v || {})],
  };

  const sets = [];
  const params = [];
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined || !(key in columnMap)) continue;
    const [col, cast, transform] = columnMap[key];
    params.push(transform(val));
    sets.push(`${col} = $${params.length}${cast || ''}`);
  }

  if (sets.length === 0) {
    return userId !== null ? findByIdAndUser(id, userId) : findById(id);
  }

  params.push(id);
  const idIdx = params.length;
  if (userId !== null) {
    params.push(userId);
    const { rows } = await query(
      `UPDATE posts SET ${sets.join(', ')}
       WHERE id = $${idIdx} AND user_id = $${params.length}
       RETURNING *`,
      params
    );
    return mapPost(rows[0]);
  }

  const { rows } = await query(
    `UPDATE posts SET ${sets.join(', ')} WHERE id = $${idIdx} RETURNING *`,
    params
  );
  return mapPost(rows[0]);
}

export async function bulkUpdateStatus(userId, postIds, status) {
  const numericIds = postIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
  if (!numericIds.length) return 0;

  let sql;
  if (status === 'Approved') {
    sql = `UPDATE posts
           SET status = 'Approved', approved_at = NOW(), error_message = ''
           WHERE user_id = $1 AND status <> 'Published' AND id = ANY($2::int[])`;
  } else if (status === 'Cancelled') {
    sql = `UPDATE posts
           SET status = 'Cancelled', approved_at = NULL, scheduled_at = NULL
           WHERE user_id = $1 AND status <> 'Published' AND id = ANY($2::int[])`;
  } else {
    sql = `UPDATE posts
           SET status = 'Pending Approval', approved_at = NULL
           WHERE user_id = $1 AND status <> 'Published' AND id = ANY($2::int[])`;
  }

  const result = await query(sql, [userId, numericIds]);
  return result.rowCount;
}

export async function deletePost(id, userId) {
  const result = await query('DELETE FROM posts WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rowCount > 0;
}

export async function hasScheduleConflict(userId, utcDate, excludePostId = null) {
  const start = new Date(utcDate.getTime() - 5 * 60 * 1000);
  const end = new Date(utcDate.getTime() + 5 * 60 * 1000);
  const sql = excludePostId
    ? `SELECT id FROM posts
       WHERE user_id = $1 AND id <> $2 AND status = 'Scheduled'
         AND scheduled_at BETWEEN $3 AND $4
       LIMIT 1`
    : `SELECT id FROM posts
       WHERE user_id = $1 AND status = 'Scheduled'
         AND scheduled_at BETWEEN $2 AND $3
       LIMIT 1`;
  const params = excludePostId
    ? [userId, excludePostId, toPgTimestamp(start), toPgTimestamp(end)]
    : [userId, toPgTimestamp(start), toPgTimestamp(end)];
  const { rows } = await query(sql, params);
  return rows.length > 0;
}

export async function listScheduledDates(userId) {
  const { rows } = await query(
    `SELECT scheduled_at FROM posts
     WHERE user_id = $1 AND status = 'Scheduled' AND scheduled_at IS NOT NULL`,
    [userId]
  );
  return rows.map((r) => toIsoOrNull(r.scheduled_at));
}

export async function listApprovedForScheduling(userId, campaignId = null, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  if (campaignId) {
    const { rows } = await query(
      `SELECT * FROM posts
       WHERE user_id = $1 AND campaign_id = $2 AND status = 'Approved' AND approved_at IS NOT NULL
       ORDER BY created_at ASC
       LIMIT $3`,
      [userId, Number(campaignId), safeLimit]
    );
    return rows.map(mapPost);
  }
  const { rows } = await query(
    `SELECT * FROM posts
     WHERE user_id = $1 AND status = 'Approved' AND approved_at IS NOT NULL
     ORDER BY created_at ASC
     LIMIT $2`,
    [userId, safeLimit]
  );
  return rows.map(mapPost);
}

export async function listCalendarPosts(userId) {
  const { rows } = await query(
    `SELECT * FROM posts
     WHERE user_id = $1 AND scheduled_at IS NOT NULL
       AND status IN ('Scheduled', 'Publishing', 'Published', 'Failed')
     ORDER BY scheduled_at ASC
     LIMIT 500`,
    [userId]
  );
  return rows.map(mapPost);
}

export async function getDashboardStats(userId) {
  const { rows } = await query(
    `SELECT
       COUNT(*)::int AS "totalGenerated",
       COUNT(*) FILTER (WHERE status = 'Scheduled')::int AS scheduled,
       COUNT(*) FILTER (WHERE status = 'Published')::int AS published,
       COUNT(*) FILTER (WHERE status IN ('Draft', 'Generated', 'Pending Approval'))::int AS "pendingApproval",
       COUNT(*) FILTER (WHERE status = 'Failed')::int AS failed
     FROM posts
     WHERE user_id = $1`,
    [userId]
  );
  const r = rows[0] || {};
  return {
    totalGenerated: Number(r.totalGenerated || 0),
    scheduled: Number(r.scheduled || 0),
    published: Number(r.published || 0),
    pendingApproval: Number(r.pendingApproval || 0),
    failed: Number(r.failed || 0),
  };
}

export async function listUpcomingScheduled(userId, limit = 6) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 6));
  const { rows } = await query(
    `SELECT id, title, caption, platforms, status, scheduled_at
     FROM posts
     WHERE user_id = $1 AND status = 'Scheduled' AND scheduled_at >= NOW()
     ORDER BY scheduled_at ASC
     LIMIT $2`,
    [userId, safeLimit]
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title || '',
    caption: r.caption || '',
    platforms: parseJson(r.platforms, []),
    status: r.status,
    scheduledAt: toIsoOrNull(r.scheduled_at),
  }));
}

export async function listWindowPosts(userId, rangeStart, rangeEnd) {
  const { rows } = await query(
    `SELECT status, scheduled_at, published_at
     FROM posts
     WHERE user_id = $1
       AND (scheduled_at BETWEEN $2 AND $3 OR published_at BETWEEN $2 AND $3)`,
    [userId, toPgTimestamp(rangeStart), toPgTimestamp(rangeEnd)]
  );
  return rows.map((r) => ({
    status: r.status,
    scheduledAt: toIsoOrNull(r.scheduled_at),
    publishedAt: toIsoOrNull(r.published_at),
  }));
}

export async function listAllForAnalytics(userId) {
  const { rows } = await query(
    `SELECT id, status, platforms, scheduled_at, published_at, created_at, analytics, is_demo
     FROM posts
     WHERE user_id = $1`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    platforms: parseJson(r.platforms, []),
    scheduledAt: toIsoOrNull(r.scheduled_at),
    publishedAt: toIsoOrNull(r.published_at),
    createdAt: toIsoOrNull(r.created_at),
    analytics: parseJson(r.analytics, null),
    isDemo: Boolean(r.is_demo),
  }));
}

export async function listLivePublished(userId, limit = 25) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const { rows } = await query(
    `SELECT * FROM posts
     WHERE user_id = $1 AND status = 'Published' AND is_demo = FALSE
     ORDER BY published_at DESC
     LIMIT $2`,
    [userId, safeLimit]
  );
  return rows.map(mapPost);
}

// --- Publishing Engine atomic locking queries ---

export async function recoverStaleLocks(timeoutMinutes) {
  const cutoff = toPgTimestamp(new Date(Date.now() - timeoutMinutes * 60 * 1000));
  await query(
    `UPDATE posts SET status = 'Scheduled', locked_at = NULL
     WHERE status = 'Publishing' AND locked_at < $1`,
    [cutoff]
  );
}

export async function listDuePostIds(limit = 10) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const { rows } = await query(
    `SELECT id FROM posts
     WHERE status = 'Scheduled'
       AND approved_at IS NOT NULL
       AND scheduled_at <= NOW()
       AND (next_retry_at IS NULL OR next_retry_at <= NOW())
     ORDER BY scheduled_at ASC
     LIMIT $1`,
    [safeLimit]
  );
  return rows.map((r) => r.id);
}

export async function claimPostForPublishing(postId) {
  const { rows } = await query(
    `UPDATE posts
     SET status = 'Publishing', locked_at = NOW()
     WHERE id = $1
       AND status = 'Scheduled'
       AND approved_at IS NOT NULL
       AND scheduled_at <= NOW()
       AND (next_retry_at IS NULL OR next_retry_at <= NOW())
     RETURNING *`,
    [postId]
  );
  return mapPost(rows[0]);
}
