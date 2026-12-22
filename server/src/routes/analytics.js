import express from 'express';
import { DateTime } from 'luxon';
import { requireAuth } from '../middleware/auth.js';
import * as PostModel from '../models/Post.js';
import * as SocialAccountModel from '../models/SocialAccount.js';
import * as PublishingHistoryModel from '../models/PublishingHistory.js';
import { decryptToken } from '../utils/crypto.js';
import { fetchMetaPostInsights } from '../services/metaPublishService.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const period = req.query.period === 'monthly' ? 'monthly' : 'weekly';
    const tz = req.user.defaultTimezone || 'UTC';

    const allPosts = await PostModel.listAllForAnalytics(userId);

    let published = 0;
    let demoPublished = 0;
    let scheduled = 0;
    let failed = 0;
    const platformMap = { instagram: 0, facebook: 0 };
    let impressions = 0;
    let reach = 0;
    let likes = 0;
    let comments = 0;
    let syncedPostsCount = 0;

    for (const p of allPosts) {
      if (p.status === 'Published') {
        published += 1;
        if (p.isDemo) demoPublished += 1;
      } else if (p.status === 'Scheduled') {
        scheduled += 1;
      } else if (p.status === 'Failed') {
        failed += 1;
      }

      for (const pl of p.platforms || []) {
        if (pl in platformMap) platformMap[pl] += 1;
      }
      if (p.analytics?.lastSyncedAt && !p.isDemo) {
        syncedPostsCount += 1;
        impressions += p.analytics.impressions || 0;
        reach += p.analytics.reach || 0;
        likes += p.analytics.likes || 0;
        comments += p.analytics.comments || 0;
      }
    }

    const platformStats = [
      { platform: 'Instagram', total: platformMap.instagram },
      { platform: 'Facebook', total: platformMap.facebook },
    ];

    const reportSeries = [];
    if (period === 'weekly') {
      const start = DateTime.now().setZone(tz).startOf('day').minus({ days: 6 });
      for (let i = 0; i < 7; i += 1) {
        const d = start.plus({ days: i });
        const key = d.toFormat('yyyy-LL-dd');
        let pub = 0;
        let sch = 0;
        let fail = 0;
        for (const p of allPosts) {
          const ref = p.publishedAt || p.scheduledAt || p.createdAt;
          if (!ref) continue;
          const pKey = DateTime.fromISO(ref).setZone(tz).toFormat('yyyy-LL-dd');
          if (pKey !== key) continue;
          if (p.status === 'Published') pub += 1;
          else if (p.status === 'Scheduled') sch += 1;
          else if (p.status === 'Failed') fail += 1;
        }
        reportSeries.push({ label: d.toFormat('ccc d'), published: pub, scheduled: sch, failed: fail });
      }
    } else {
      const start = DateTime.now().setZone(tz).startOf('week').minus({ weeks: 3 });
      for (let w = 0; w < 4; w += 1) {
        const ws = start.plus({ weeks: w });
        const we = ws.endOf('week');
        let pub = 0;
        let sch = 0;
        let fail = 0;
        for (const p of allPosts) {
          const ref = p.publishedAt || p.scheduledAt || p.createdAt;
          if (!ref) continue;
          const dt = DateTime.fromISO(ref).setZone(tz);
          if (dt < ws || dt > we) continue;
          if (p.status === 'Published') pub += 1;
          else if (p.status === 'Scheduled') sch += 1;
          else if (p.status === 'Failed') fail += 1;
        }
        reportSeries.push({ label: `Wk ${ws.toFormat('MMM d')}`, published: pub, scheduled: sch, failed: fail });
      }
    }

    res.json({
      summary: { published, demoPublished, scheduled, failed },
      platformStats,
      reportSeries,
      engagement:
        syncedPostsCount > 0
          ? { syncedPostsCount, impressions, reach, likes, comments }
          : null,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const history = await PublishingHistoryModel.listByUser(req.user.id, req.query.limit || 100);
    res.json({ history });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh-insights', async (req, res, next) => {
  try {
    const livePosts = await PostModel.listLivePublished(req.user.id, 25);

    if (livePosts.length === 0) {
      return res.json({
        updated: 0,
        message: 'No live published Meta posts found. Demo posts do not have real API analytics.',
      });
    }

    const accounts = await SocialAccountModel.listActiveLiveByUser(req.user.id);
    const tokenByPlatform = {};
    for (const acc of accounts) {
      try {
        tokenByPlatform[acc.platform] = decryptToken(acc.encryptedAccessToken);
      } catch {
        // Ignore invalid stored token
      }
    }

    let updated = 0;
    for (const post of livePosts) {
      let metrics = null;
      for (const pl of ['instagram', 'facebook']) {
        const pid = post.platformPostIds?.[pl];
        const tok = tokenByPlatform[pl];
        if (!pid || !tok || pid.startsWith('DEMO_')) continue;
        const data = await fetchMetaPostInsights({
          platform: pl,
          platformPostId: pid,
          accessToken: tok,
        });
        if (data) {
          metrics = { ...(metrics || {}), ...data };
        }
      }
      if (metrics) {
        await PostModel.updatePost(post.id, req.user.id, {
          analytics: {
            impressions: metrics.impressions ?? post.analytics?.impressions ?? null,
            reach: metrics.reach ?? post.analytics?.reach ?? null,
            likes: metrics.likes ?? post.analytics?.likes ?? null,
            comments: metrics.comments ?? post.analytics?.comments ?? null,
            shares: metrics.shares ?? post.analytics?.shares ?? null,
            lastSyncedAt: new Date().toISOString(),
          },
        });
        updated += 1;
      }
    }

    res.json({
      updated,
      message: updated
        ? `Synced live Meta insights for ${updated} post(s).`
        : 'Meta API returned no new insights for your published posts.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
