import { all, get, run, withTransaction } from '../config/db.js';
import { nowIso, parseJson, toIsoOrNull, toSqlTimestamp } from '../utils/dbHelpers.js';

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
  return mapPost(get('SELECT * FROM posts WHERE id = ? LIMIT 1', [Number(id)]));
}

export async function findByIdAndUser(id, userId) {
  return mapPost(
    get('SELECT * FROM posts WHERE id = ? AND user_id = ? LIMIT 1', [Number(id), Number(userId)])
  );
}

export async function listByUser(userId, filters = {}) {
  const where = ['user_id = ?'];
  const params = [Number(userId)];

  if (filters.status) {
    where.push('status = ?');
    params.push(filters.status);
  }
  if (filters.platform) {
    where.push('EXISTS (SELECT 1 FROM json_each(platforms) WHERE value = ?)');
    params.push(filters.platform);
  }
  if (filters.contentType) {
    where.push('content_type = ?');
    params.push(filters.contentType);
  }
  if (filters.campaignId) {
    where.push('campaign_id = ?');
    params.push(Number(filters.campaignId));
  }
  if (filters.search) {
    const like = `%${filters.search}%`;
    where.push('(title LIKE ? COLLATE NOCASE OR caption LIKE ? COLLATE NOCASE OR description LIKE ? COLLATE NOCASE)');
    params.push(like, like, like);
  }

  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 100));
  const page = Math.max(1, Number(filters.page) || 1);
  const offset = (page - 1) * limit;
  const whereSql = where.join(' AND ');

  const countRow = get(`SELECT COUNT(*) AS total FROM posts WHERE ${whereSql}`, params);
  const rows = all(
    `SELECT * FROM posts
     WHERE ${whereSql}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    posts: rows.map(mapPost),
    total: Number(countRow?.total || 0),
    page,
    limit,
  };
}

export async function getRecentCaptions(userId, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  return all('SELECT caption FROM posts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?', [
    Number(userId),
    safeLimit,
  ]).map((r) => r.caption);
}

export async function insertManyPosts(items) {
  if (!items.length) return [];
  return withTransaction(() => {
    const now = nowIso();
    const inserted = [];
    for (const item of items) {
      const row = get(
        `INSERT INTO posts (
          user_id, campaign_id, title, caption, description, hashtags, call_to_action,
          image_prompt, video_prompt, content_type, language, tone, media_url, media_type,
          platforms, scheduled_at, timezone, status, approved_at, platform_post_ids,
          platform_responses, error_message, is_demo, analytics, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *`,
        [
          Number(item.userId),
          item.campaignId ? Number(item.campaignId) : null,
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
          toSqlTimestamp(item.scheduledAt),
          item.timezone || 'UTC',
          item.status || 'Pending Approval',
          toSqlTimestamp(item.approvedAt),
          JSON.stringify({ instagram: '', facebook: '' }),
          JSON.stringify({}),
          item.errorMessage || '',
          item.isDemo ? 1 : 0,
          JSON.stringify({
            impressions: null,
            reach: null,
            likes: null,
            comments: null,
            shares: null,
            lastSyncedAt: null,
          }),
          now,
          now,
        ]
      );
      inserted.push(mapPost(row));
    }
    return inserted;
  });
}

export async function updatePost(id, userId, fields) {
  const columnMap = {
    title: ['title', (v) => v],
    caption: ['caption', (v) => v],
    description: ['description', (v) => v],
    hashtags: ['hashtags', (v) => JSON.stringify(v || [])],
    callToAction: ['call_to_action', (v) => v],
    imagePrompt: ['image_prompt', (v) => v],
    videoPrompt: ['video_prompt', (v) => v],
    contentType: ['content_type', (v) => v],
    platforms: ['platforms', (v) => JSON.stringify(v || [])],
    mediaUrl: ['media_url', (v) => v],
    mediaType: ['media_type', (v) => v],
    scheduledAt: ['scheduled_at', toSqlTimestamp],
    timezone: ['timezone', (v) => v],
    status: ['status', (v) => v],
    approvedAt: ['approved_at', toSqlTimestamp],
    publishedAt: ['published_at', toSqlTimestamp],
    platformPostIds: ['platform_post_ids', (v) => JSON.stringify(v || {})],
    platformResponses: ['platform_responses', (v) => JSON.stringify(v || {})],
    errorMessage: ['error_message', (v) => v],
    retryCount: ['retry_count', (v) => Number(v || 0)],
    nextRetryAt: ['next_retry_at', toSqlTimestamp],
    lockedAt: ['locked_at', toSqlTimestamp],
    isDemo: ['is_demo', (v) => (v ? 1 : 0)],
    analytics: ['analytics', (v) => JSON.stringify(v || {})],
  };

  const sets = [];
  const params = [];
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined || !(key in columnMap)) continue;
    const [col, transform] = columnMap[key];
    sets.push(`${col} = ?`);
    params.push(transform(val));
  }

  if (sets.length === 0) {
    return userId !== null ? findByIdAndUser(id, userId) : findById(id);
  }

  sets.push('updated_at = ?');
  params.push(nowIso(), Number(id));
  if (userId !== null) {
    params.push(Number(userId));
    const row = get(
      `UPDATE posts SET ${sets.join(', ')} WHERE id = ? AND user_id = ? RETURNING *`,
      params
    );
    return mapPost(row);
  }

  const row = get(`UPDATE posts SET ${sets.join(', ')} WHERE id = ? RETURNING *`, params);
  return mapPost(row);
}

export async function bulkUpdateStatus(userId, postIds, status) {
  const numericIds = postIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
  if (!numericIds.length) return 0;
  const placeholders = numericIds.map(() => '?').join(',');
  const now = nowIso();

  let sql;
  let params;
  if (status === 'Approved') {
    sql = `UPDATE posts
           SET status = 'Approved', approved_at = ?, error_message = '', updated_at = ?
           WHERE user_id = ? AND status <> 'Published' AND id IN (${placeholders})`;
    params = [now, now, Number(userId), ...numericIds];
  } else if (status === 'Cancelled') {
    sql = `UPDATE posts
           SET status = 'Cancelled', approved_at = NULL, scheduled_at = NULL, updated_at = ?
           WHERE user_id = ? AND status <> 'Published' AND id IN (${placeholders})`;
    params = [now, Number(userId), ...numericIds];
  } else {
    sql = `UPDATE posts
           SET status = 'Pending Approval', approved_at = NULL, updated_at = ?
           WHERE user_id = ? AND status <> 'Published' AND id IN (${placeholders})`;
    params = [now, Number(userId), ...numericIds];
  }

  return run(sql, params).changes;
}

export async function deletePost(id, userId) {
  return run('DELETE FROM posts WHERE id = ? AND user_id = ?', [Number(id), Number(userId)]).changes > 0;
}

export async function hasScheduleConflict(userId, utcDate, excludePostId = null) {
  const start = toSqlTimestamp(new Date(utcDate.getTime() - 5 * 60 * 1000));
  const end = toSqlTimestamp(new Date(utcDate.getTime() + 5 * 60 * 1000));
  const row = excludePostId
    ? get(
        `SELECT id FROM posts
         WHERE user_id = ? AND id <> ? AND status = 'Scheduled'
           AND scheduled_at BETWEEN ? AND ?
         LIMIT 1`,
        [Number(userId), Number(excludePostId), start, end]
      )
    : get(
        `SELECT id FROM posts
         WHERE user_id = ? AND status = 'Scheduled'
           AND scheduled_at BETWEEN ? AND ?
         LIMIT 1`,
        [Number(userId), start, end]
      );
  return Boolean(row);
}

export async function listScheduledDates(userId) {
  return all(
    `SELECT scheduled_at FROM posts
     WHERE user_id = ? AND status = 'Scheduled' AND scheduled_at IS NOT NULL`,
    [Number(userId)]
  ).map((r) => toIsoOrNull(r.scheduled_at));
}

export async function listApprovedForScheduling(userId, campaignId = null, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  if (campaignId) {
    return all(
      `SELECT * FROM posts
       WHERE user_id = ? AND campaign_id = ? AND status = 'Approved' AND approved_at IS NOT NULL
       ORDER BY created_at ASC
       LIMIT ?`,
      [Number(userId), Number(campaignId), safeLimit]
    ).map(mapPost);
  }
  return all(
    `SELECT * FROM posts
     WHERE user_id = ? AND status = 'Approved' AND approved_at IS NOT NULL
     ORDER BY created_at ASC
     LIMIT ?`,
    [Number(userId), safeLimit]
  ).map(mapPost);
}

export async function listCalendarPosts(userId) {
  return all(
    `SELECT * FROM posts
     WHERE user_id = ? AND scheduled_at IS NOT NULL
       AND status IN ('Scheduled', 'Publishing', 'Published', 'Failed')
     ORDER BY scheduled_at ASC
     LIMIT 500`,
    [Number(userId)]
  ).map(mapPost);
}

export async function getDashboardStats(userId) {
  const r = get(
    `SELECT
       COUNT(*) AS totalGenerated,
       SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END) AS scheduled,
       SUM(CASE WHEN status = 'Published' THEN 1 ELSE 0 END) AS published,
       SUM(CASE WHEN status IN ('Draft', 'Generated', 'Pending Approval') THEN 1 ELSE 0 END) AS pendingApproval,
       SUM(CASE WHEN status = 'Failed' THEN 1 ELSE 0 END) AS failed
     FROM posts
     WHERE user_id = ?`,
    [Number(userId)]
  );
  return {
    totalGenerated: Number(r?.totalGenerated || 0),
    scheduled: Number(r?.scheduled || 0),
    published: Number(r?.published || 0),
    pendingApproval: Number(r?.pendingApproval || 0),
    failed: Number(r?.failed || 0),
  };
}

export async function listUpcomingScheduled(userId, limit = 6) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 6));
  return all(
    `SELECT id, title, caption, platforms, status, scheduled_at
     FROM posts
     WHERE user_id = ? AND status = 'Scheduled' AND scheduled_at >= ?
     ORDER BY scheduled_at ASC
     LIMIT ?`,
    [Number(userId), nowIso(), safeLimit]
  ).map((r) => ({
    id: r.id,
    title: r.title || '',
    caption: r.caption || '',
    platforms: parseJson(r.platforms, []),
    status: r.status,
    scheduledAt: toIsoOrNull(r.scheduled_at),
  }));
}

export async function listWindowPosts(userId, rangeStart, rangeEnd) {
  const s = toSqlTimestamp(rangeStart);
  const e = toSqlTimestamp(rangeEnd);
  return all(
    `SELECT status, scheduled_at, published_at
     FROM posts
     WHERE user_id = ?
       AND ((scheduled_at BETWEEN ? AND ?) OR (published_at BETWEEN ? AND ?))`,
    [Number(userId), s, e, s, e]
  ).map((r) => ({
    status: r.status,
    scheduledAt: toIsoOrNull(r.scheduled_at),
    publishedAt: toIsoOrNull(r.published_at),
  }));
}

export async function listAllForAnalytics(userId) {
  return all(
    `SELECT id, status, platforms, scheduled_at, published_at, created_at, analytics, is_demo
     FROM posts
     WHERE user_id = ?`,
    [Number(userId)]
  ).map((r) => ({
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
  return all(
    `SELECT * FROM posts
     WHERE user_id = ? AND status = 'Published' AND is_demo = 0
     ORDER BY published_at DESC
     LIMIT ?`,
    [Number(userId), safeLimit]
  ).map(mapPost);
}

// --- Publishing Engine atomic locking queries ---

export async function recoverStaleLocks(timeoutMinutes) {
  const cutoff = toSqlTimestamp(new Date(Date.now() - timeoutMinutes * 60 * 1000));
  run(
    `UPDATE posts SET status = 'Scheduled', locked_at = NULL, updated_at = ?
     WHERE status = 'Publishing' AND locked_at < ?`,
    [nowIso(), cutoff]
  );
}

export async function listDuePostIds(limit = 10) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const now = nowIso();
  return all(
    `SELECT id FROM posts
     WHERE status = 'Scheduled'
       AND approved_at IS NOT NULL
       AND scheduled_at <= ?
       AND (next_retry_at IS NULL OR next_retry_at <= ?)
     ORDER BY scheduled_at ASC
     LIMIT ?`,
    [now, now, safeLimit]
  ).map((r) => r.id);
}

export async function claimPostForPublishing(postId) {
  const now = nowIso();
  const row = get(
    `UPDATE posts
     SET status = 'Publishing', locked_at = ?, updated_at = ?
     WHERE id = ?
       AND status = 'Scheduled'
       AND approved_at IS NOT NULL
       AND scheduled_at <= ?
       AND (next_retry_at IS NULL OR next_retry_at <= ?)
     RETURNING *`,
    [now, now, Number(postId), now, now]
  );
  return mapPost(row);
}
