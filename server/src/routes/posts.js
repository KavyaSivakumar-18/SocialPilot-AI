import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import * as PostModel from '../models/Post.js';
import { regenerateSinglePostWithGemini } from '../services/aiTextService.js';

const router = express.Router();
router.use(requireAuth);

const createSchema = z.object({
  title: z.string().max(200).optional().default(''),
  caption: z.string().min(1).max(5000),
  description: z.string().max(5000).optional().default(''),
  hashtags: z.array(z.string()).optional().default([]),
  callToAction: z.string().max(500).optional().default(''),
  contentType: z.string().max(100).optional().default('Promotional posts'),
  language: z.string().max(60).optional().default('English'),
  tone: z.string().max(80).optional().default('Professional'),
  platforms: z.array(z.enum(['instagram', 'facebook'])).min(1).default(['instagram', 'facebook']),
  mediaUrl: z.string().max(1500).optional().default(''),
  mediaType: z.enum(['none', 'image', 'video']).optional().default('none'),
  status: z.enum(['Draft', 'Pending Approval']).optional().default('Draft'),
});

const updateSchema = z.object({
  title: z.string().max(200).optional(),
  caption: z.string().min(1).max(5000).optional(),
  description: z.string().max(5000).optional(),
  hashtags: z.array(z.string()).optional(),
  callToAction: z.string().max(500).optional(),
  contentType: z.string().max(100).optional(),
  platforms: z.array(z.enum(['instagram', 'facebook'])).min(1).optional(),
  mediaUrl: z.string().max(1500).optional(),
  mediaType: z.enum(['none', 'image', 'video']).optional(),
});

const bulkStatusSchema = z.object({
  postIds: z.array(z.union([z.number(), z.string()])).min(1).max(200),
  status: z.enum(['Approved', 'Cancelled', 'Pending Approval']),
});

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError('Invalid post ID.', 400);
  }
  return id;
}

router.post('/', validate(createSchema), async (req, res, next) => {
  try {
    const [post] = await PostModel.insertManyPosts([
      {
        userId: req.user.id,
        campaignId: null,
        ...req.body,
        timezone: req.user.defaultTimezone || 'UTC',
        isDemo: false,
      },
    ]);
    res.status(201).json({ post });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const result = await PostModel.listByUser(req.user.id, {
      status: req.query.status,
      platform: req.query.platform,
      contentType: req.query.contentType,
      campaignId: req.query.campaignId,
      search: req.query.search,
      limit: req.query.limit,
      page: req.query.page,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const post = await PostModel.findByIdAndUser(parseId(req.params.id), req.user.id);
    if (!post) throw new AppError('Post not found.', 404);
    res.json({ post });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', validate(updateSchema), async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const existing = await PostModel.findByIdAndUser(id, req.user.id);
    if (!existing) throw new AppError('Post not found.', 404);
    if (existing.status === 'Published') {
      throw new AppError('Published posts cannot be edited.', 400);
    }

    const post = await PostModel.updatePost(id, req.user.id, req.body);
    res.json({ post });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const existing = await PostModel.findByIdAndUser(id, req.user.id);
    if (!existing) throw new AppError('Post not found.', 404);
    if (existing.status === 'Published') throw new AppError('Post is already published.', 400);

    const post = await PostModel.updatePost(id, req.user.id, {
      status: 'Approved',
      approvedAt: new Date(),
      errorMessage: '',
    });
    res.json({ post });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reject', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const existing = await PostModel.findByIdAndUser(id, req.user.id);
    if (!existing) throw new AppError('Post not found.', 404);
    if (existing.status === 'Published') throw new AppError('Published posts cannot be rejected.', 400);

    const post = await PostModel.updatePost(id, req.user.id, {
      status: 'Cancelled',
      approvedAt: null,
      scheduledAt: null,
    });
    res.json({ post });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/regenerate', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const existing = await PostModel.findByIdAndUser(id, req.user.id);
    if (!existing) throw new AppError('Post not found.', 404);
    if (existing.status === 'Published') {
      throw new AppError('Published posts cannot be regenerated.', 400);
    }

    const updated = await regenerateSinglePostWithGemini(existing);
    const post = await PostModel.updatePost(id, req.user.id, {
      title: updated.title,
      caption: updated.caption,
      description: updated.description,
      hashtags: updated.hashtags,
      callToAction: updated.callToAction,
      imagePrompt: updated.imagePrompt,
      videoPrompt: updated.videoPrompt,
      status: 'Pending Approval',
      approvedAt: null,
      isDemo: false,
    });

    res.json({ post });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk-status', validate(bulkStatusSchema), async (req, res, next) => {
  try {
    const modifiedCount = await PostModel.bulkUpdateStatus(
      req.user.id,
      req.body.postIds,
      req.body.status
    );
    res.json({ modifiedCount });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await PostModel.deletePost(parseId(req.params.id), req.user.id);
    if (!deleted) throw new AppError('Post not found.', 404);
    res.json({ message: 'Post deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
