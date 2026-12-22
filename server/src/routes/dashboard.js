import express from 'express';
import { DateTime } from 'luxon';
import { requireAuth } from '../middleware/auth.js';
import * as PostModel from '../models/Post.js';
import * as SocialAccountModel from '../models/SocialAccount.js';
import * as NotificationModel from '../models/Notification.js';

const router = express.Router();
router.use(requireAuth);

router.get('/stats', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [postStats, connectedAccounts, upcomingPosts, recentActivity] = await Promise.all([
      PostModel.getDashboardStats(userId),
      SocialAccountModel.countActiveByUser(userId),
      PostModel.listUpcomingScheduled(userId, 6),
      NotificationModel.listByUser(userId, 8),
    ]);

    const tz = req.user.defaultTimezone || 'UTC';
    const startDay = DateTime.now().setZone(tz).startOf('day').minus({ days: 2 });
    const days = Array.from({ length: 7 }, (_, i) => startDay.plus({ days: i }));
    const rangeStart = days[0].toUTC().toJSDate();
    const rangeEnd = days[6].endOf('day').toUTC().toJSDate();

    const windowPosts = await PostModel.listWindowPosts(userId, rangeStart, rangeEnd);

    const weeklyOverview = days.map((d) => {
      const key = d.toFormat('yyyy-LL-dd');
      let sch = 0;
      let pub = 0;
      let fail = 0;
      for (const p of windowPosts) {
        const refDate = p.status === 'Published' && p.publishedAt ? p.publishedAt : p.scheduledAt;
        if (!refDate) continue;
        const pKey = DateTime.fromISO(refDate).setZone(tz).toFormat('yyyy-LL-dd');
        if (pKey !== key) continue;
        if (p.status === 'Published') pub += 1;
        else if (p.status === 'Failed') fail += 1;
        else if (p.status === 'Scheduled') sch += 1;
      }
      return {
        date: key,
        label: d.toFormat('ccc d'),
        scheduled: sch,
        published: pub,
        failed: fail,
      };
    });

    res.json({
      stats: {
        ...postStats,
        connectedAccounts,
      },
      weeklyOverview,
      upcomingPosts,
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
