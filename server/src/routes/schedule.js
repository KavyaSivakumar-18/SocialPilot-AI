import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import * as PostModel from '../models/Post.js';
import * as CampaignModel from '../models/Campaign.js';
import { generateAvailableSlots, localToUtcDate } from '../utils/schedulerUtils.js';
import { createNotification } from '../services/notificationService.js';
import { publishPostNow } from '../services/publishingEngine.js';

const router = express.Router();
router.use(requireAuth);

const singleSchema = z.object({
  postId: z.union([z.number(), z.string()]),
  localDateTime: z.string().min(10),
  timezone: z.string().default('UTC'),
});

const bulkSchema = z.object({
  campaignId: z.union([z.number(), z.string()]).optional(),
  startDate: z.string().min(8),
  endDate: z.string().min(8),
  postsPerDay: z.number().int().min(1).max(48).default(3),
  publishingTimes: z.array(z.string()).min(1),
  platforms: z.array(z.enum(['instagram', 'facebook'])).min(1).optional(),
  timezone: z.string().default('UTC'),
});

const rescheduleSchema = z.object({
  localDateTime: z.string().min(10),
  timezone: z.string().default('UTC'),
});

function parseId(raw, label = 'ID') {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(`Invalid ${label}.`, 400);
  return id;
}

router.get('/calendar', async (req, res, next) => {
  try {
    const posts = await PostModel.listCalendarPosts(req.user.id);
    res.json({ posts });
  } catch (err) {
    next(err);
  }
});

router.post('/single', validate(singleSchema), async (req, res, next) => {
  try {
    const postId = parseId(req.body.postId, 'postId');
    const { localDateTime, timezone } = req.body;
    const post = await PostModel.findByIdAndUser(postId, req.user.id);
    if (!post) throw new AppError('Post not found.', 404);
    if (!['Approved', 'Scheduled', 'Failed'].includes(post.status) || !post.approvedAt) {
      throw new AppError(
        'Only approved posts can be scheduled. Approve this post first in the Content Library.',
        400
      );
    }

    const utcDate = localToUtcDate(localDateTime, timezone);
    if (utcDate.getTime() < Date.now() + 30 * 1000) {
      throw new AppError('Scheduled time must be in the future.', 400);
    }

    const conflict = await PostModel.hasScheduleConflict(req.user.id, utcDate, post.id);
    if (conflict) {
      throw new AppError(
        'Another post is already scheduled within 5 minutes of that time. Pick a different slot.',
        409
      );
    }

    const updated = await PostModel.updatePost(post.id, req.user.id, {
      scheduledAt: utcDate,
      timezone,
      status: 'Scheduled',
      errorMessage: '',
      nextRetryAt: null,
    });

    res.json({ post: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk', validate(bulkSchema), async (req, res, next) => {
  try {
    const { campaignId, startDate, endDate, postsPerDay, publishingTimes, platforms, timezone } =
      req.body;
    const parsedCampaignId = campaignId ? parseId(campaignId, 'campaignId') : null;

    const postsToSchedule = await PostModel.listApprovedForScheduling(
      req.user.id,
      parsedCampaignId,
      100
    );
    if (postsToSchedule.length === 0) {
      throw new AppError(
        'No approved posts found to schedule. Approve posts in the Content Library first.',
        400
      );
    }

    const existingDates = await PostModel.listScheduledDates(req.user.id);
    const slots = generateAvailableSlots({
      startDate,
      endDate,
      publishingTimes,
      postsPerDay,
      timezone,
      neededCount: postsToSchedule.length,
      existingScheduledDates: existingDates,
    });

    if (slots.length === 0) {
      throw new AppError(
        'No free future publishing slots available in the selected date range. Extend the end date or increase posts per day.',
        400
      );
    }

    const count = Math.min(postsToSchedule.length, slots.length);
    for (let i = 0; i < count; i += 1) {
      const p = postsToSchedule[i];
      await PostModel.updatePost(p.id, req.user.id, {
        scheduledAt: slots[i],
        timezone,
        status: 'Scheduled',
        errorMessage: '',
        nextRetryAt: null,
        platforms: platforms && platforms.length ? platforms : undefined,
      });
    }

    if (parsedCampaignId) {
      await CampaignModel.updateSchedule(parsedCampaignId, req.user.id, {
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        postsPerDay,
        publishingTimes,
        timezone,
        status: 'Scheduled',
      });
    }

    await createNotification({
      userId: req.user.id,
      title: 'Campaign Scheduled',
      message: `Distributed ${count} approved post(s) across ${startDate} to ${endDate} (${timezone}).`,
      type: 'info',
      category: 'campaign',
      metadata: { campaignId: parsedCampaignId, scheduledCount: count },
    });

    res.json({
      scheduledCount: count,
      skippedCount: Math.max(0, postsToSchedule.length - count),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:postId', validate(rescheduleSchema), async (req, res, next) => {
  try {
    const postId = parseId(req.params.postId, 'postId');
    const post = await PostModel.findByIdAndUser(postId, req.user.id);
    if (!post) throw new AppError('Post not found.', 404);
    if (post.status === 'Published') throw new AppError('Cannot reschedule a published post.', 400);

    const utcDate = localToUtcDate(req.body.localDateTime, req.body.timezone);
    if (utcDate.getTime() < Date.now() + 30 * 1000) {
      throw new AppError('New scheduled time must be in the future.', 400);
    }

    const conflict = await PostModel.hasScheduleConflict(req.user.id, utcDate, post.id);
    if (conflict) {
      throw new AppError('Time slot conflicts with another scheduled post (within 5 min).', 409);
    }

    const updated = await PostModel.updatePost(post.id, req.user.id, {
      scheduledAt: utcDate,
      timezone: req.body.timezone,
      status: 'Scheduled',
      approvedAt: post.approvedAt ? new Date(post.approvedAt) : new Date(),
      nextRetryAt: null,
    });

    res.json({ post: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:postId/publish-now', async (req, res, next) => {
  try {
    const postId = parseId(req.params.postId, 'postId');
    const post = await PostModel.findByIdAndUser(postId, req.user.id);
    if (!post) throw new AppError('Post not found.', 404);
    if (post.status === 'Published') {
      throw new AppError('Post is already published.', 400);
    }
    if (!post.approvedAt) {
      throw new AppError('Only approved posts can be published. Approve this post first.', 400);
    }

    await PostModel.updatePost(post.id, req.user.id, {
      scheduledAt: new Date(Date.now() - 1000),
      status: 'Scheduled',
      nextRetryAt: null,
      lockedAt: null,
    });

    const updated = await publishPostNow(post.id);
    res.json({ post: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:postId', async (req, res, next) => {
  try {
    const postId = parseId(req.params.postId, 'postId');
    const post = await PostModel.findByIdAndUser(postId, req.user.id);
    if (!post) throw new AppError('Post not found.', 404);
    if (post.status === 'Published') {
      throw new AppError('Cannot cancel an already published post.', 400);
    }

    const updated = await PostModel.updatePost(post.id, req.user.id, {
      scheduledAt: null,
      status: post.approvedAt ? 'Approved' : 'Pending Approval',
      nextRetryAt: null,
    });

    res.json({ post: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
