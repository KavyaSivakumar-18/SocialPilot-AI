import express from 'express';
import { z } from 'zod';
import env, { isGeminiConfigured } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import * as CampaignModel from '../models/Campaign.js';
import * as PostModel from '../models/Post.js';
import * as MediaAssetModel from '../models/MediaAsset.js';
import {
  generateBulkPostsWithGemini,
  generateCaptionsWithGemini,
  generateContentIdeasWithGemini,
  generateDemoTemplatePosts,
  generateFacebookPostWithGemini,
  generateHashtagsWithGemini,
  generateInstagramPostWithGemini,
  generateVideoConceptsWithGemini,
  getLastGeminiMeta,
  testGeminiConnection,
} from '../services/aiTextService.js';
import { generateImageAsset } from '../services/aiImageService.js';
import { generateVideoAsset } from '../services/aiVideoService.js';
import { createNotification } from '../services/notificationService.js';

const router = express.Router();
router.use(requireAuth, aiLimiter);

const captionsSchema = z.object({
  topic: z.string().min(2).max(1000),
  brandName: z.string().max(120).optional().default(''),
  platform: z.enum(['instagram', 'facebook', 'both']).optional().default('instagram'),
  tone: z.string().max(80).optional().default('Friendly & Engaging'),
  language: z.string().max(60).optional().default('English'),
  count: z.number().int().min(1).max(15).optional().default(5),
});

const hashtagsSchema = z.object({
  topic: z.string().min(2).max(1000),
  industry: z.string().max(120).optional().default(''),
  brandName: z.string().max(120).optional().default(''),
  platform: z.enum(['instagram', 'facebook', 'both']).optional().default('instagram'),
  count: z.number().int().min(5).max(30).optional().default(15),
});

const ideasSchema = z.object({
  topic: z.string().min(2).max(1000),
  industry: z.string().max(120).optional().default(''),
  targetAudience: z.string().max(300).optional().default(''),
  platform: z.enum(['instagram', 'facebook', 'both']).optional().default('both'),
  language: z.string().max(60).optional().default('English'),
  count: z.number().int().min(3).max(20).optional().default(8),
});

const singlePostSchema = z.object({
  topic: z.string().min(2).max(1000),
  brandName: z.string().max(120).optional().default(''),
  targetAudience: z.string().max(300).optional().default(''),
  contentType: z.string().max(100).optional().default('Promotional posts'),
  tone: z.string().max(80).optional().default('Friendly & Engaging'),
  language: z.string().max(60).optional().default('English'),
});

const savePostSchema = z.object({
  title: z.string().max(200).optional().default(''),
  caption: z.string().min(1).max(5000),
  description: z.string().max(5000).optional().default(''),
  hashtags: z.array(z.string()).optional().default([]),
  callToAction: z.string().max(500).optional().default(''),
  imagePrompt: z.string().max(2000).optional().default(''),
  videoPrompt: z.string().max(2000).optional().default(''),
  contentType: z.string().max(100).optional().default('Promotional posts'),
  language: z.string().max(60).optional().default('English'),
  tone: z.string().max(80).optional().default('Professional'),
  platforms: z.array(z.enum(['instagram', 'facebook'])).min(1),
});

const bulkPostsSchema = z.object({
  campaignName: z.string().min(1).max(160).optional(),
  brandName: z.string().min(1).max(120),
  industry: z.string().min(1).max(120),
  topic: z.string().min(2).max(1000),
  targetAudience: z.string().min(2).max(300),
  language: z.string().default('English'),
  contentType: z.string().default('Promotional posts'),
  count: z.number().int().min(1).max(100),
  tone: z.string().default('Professional'),
  platforms: z.array(z.enum(['instagram', 'facebook'])).min(1),
  useDemoTemplates: z.boolean().optional(),
});

const imageSchema = z.object({
  prompt: z.string().min(3).max(2000),
  aspectRatio: z.enum(['1:1', '4:5', '9:16', '16:9']).default('1:1'),
});

const videoSchema = z.object({
  prompt: z.string().min(3).max(2000),
  aspectRatio: z.enum(['9:16', '16:9', '1:1']).default('9:16'),
  durationSeconds: z.number().min(3).max(15).default(5),
});

const conceptSchema = z.object({
  topic: z.string().min(2).max(500),
  aspectRatio: z.enum(['9:16', '16:9', '1:1']).default('9:16'),
});

// Safe configuration status (never returns API key)
router.get('/status', (_req, res) => {
  res.json({
    configured: isGeminiConfigured(),
    model: env.geminiModel,
    sdk: '@google/genai',
  });
});

// Test live Gemini connectivity
router.get('/test', async (_req, res, next) => {
  try {
    const result = await testGeminiConnection();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 1. Caption generation
router.post('/generate-captions', validate(captionsSchema), async (req, res, next) => {
  try {
    const captions = await generateCaptionsWithGemini(req.body);
    const meta = getLastGeminiMeta();
    res.json({ model: meta.modelUsed, ...meta, captions });
  } catch (err) {
    next(err);
  }
});

// 2. Hashtag generation
router.post('/generate-hashtags', validate(hashtagsSchema), async (req, res, next) => {
  try {
    const hashtags = await generateHashtagsWithGemini(req.body);
    const meta = getLastGeminiMeta();
    res.json({ model: meta.modelUsed, ...meta, hashtags });
  } catch (err) {
    next(err);
  }
});

// 3. Content idea generation
router.post('/generate-ideas', validate(ideasSchema), async (req, res, next) => {
  try {
    const ideas = await generateContentIdeasWithGemini(req.body);
    const meta = getLastGeminiMeta();
    res.json({ model: meta.modelUsed, ...meta, ideas });
  } catch (err) {
    next(err);
  }
});

// 4. Instagram post content generation
router.post('/generate-instagram-post', validate(singlePostSchema), async (req, res, next) => {
  try {
    const post = await generateInstagramPostWithGemini(req.body);
    const meta = getLastGeminiMeta();
    res.json({ model: meta.modelUsed, ...meta, platform: 'instagram', post });
  } catch (err) {
    next(err);
  }
});

// 5. Facebook post content generation
router.post('/generate-facebook-post', validate(singlePostSchema), async (req, res, next) => {
  try {
    const post = await generateFacebookPostWithGemini(req.body);
    const meta = getLastGeminiMeta();
    res.json({ model: meta.modelUsed, ...meta, platform: 'facebook', post });
  } catch (err) {
    next(err);
  }
});

// Save a single AI-generated post into the Content Library (PostgreSQL)
router.post('/save-post', validate(savePostSchema), async (req, res, next) => {
  try {
    const [saved] = await PostModel.insertManyPosts([
      {
        userId: req.user.id,
        campaignId: null,
        ...req.body,
        timezone: req.user.defaultTimezone || 'UTC',
        status: 'Pending Approval',
        isDemo: false,
      },
    ]);
    res.status(201).json({ post: saved });
  } catch (err) {
    next(err);
  }
});

// 6. Bulk content generation (1-100 posts)
router.post('/generate-posts', validate(bulkPostsSchema), async (req, res, next) => {
  try {
    const input = req.body;
    const isDemo = Boolean(input.useDemoTemplates && req.user.demoMode && env.allowDemoMode);

    if (input.useDemoTemplates && (!req.user.demoMode || !env.allowDemoMode)) {
      throw new AppError(
        'Enable Demo Mode in Settings before using Demo Template Generation.',
        403
      );
    }

    const existingCaptions = await PostModel.getRecentCaptions(req.user.id, 100);

    const generated = isDemo
      ? generateDemoTemplatePosts(input)
      : await generateBulkPostsWithGemini({ ...input, existingCaptions });

    const campaignName =
      input.campaignName?.trim() || `${input.brandName} — ${input.topic.slice(0, 32)}`;

    const campaign = await CampaignModel.createCampaign({
      userId: req.user.id,
      campaignName,
      brandName: input.brandName,
      industry: input.industry,
      topic: input.topic,
      targetAudience: input.targetAudience,
      language: input.language,
      tone: input.tone,
      contentType: input.contentType,
      platforms: input.platforms,
      totalPosts: generated.length,
      timezone: req.user.defaultTimezone || 'UTC',
      status: 'Draft',
      isDemo,
    });

    const postDocs = await PostModel.insertManyPosts(
      generated.map((item) => ({
        userId: req.user.id,
        campaignId: campaign.id,
        title: item.title,
        caption: item.caption,
        description: item.description,
        hashtags: item.hashtags,
        callToAction: item.callToAction,
        imagePrompt: item.imagePrompt,
        videoPrompt: item.videoPrompt,
        contentType: input.contentType,
        language: input.language,
        tone: input.tone,
        platforms: input.platforms,
        timezone: req.user.defaultTimezone || 'UTC',
        status: 'Pending Approval',
        isDemo,
      }))
    );

    await createNotification({
      userId: req.user.id,
      title: isDemo ? 'Demo Campaign Created' : 'AI Content Generation Completed',
      message: `Generated ${postDocs.length} unique posts for "${campaignName}"${
        isDemo ? ' (clearly labelled DEMO templates).' : ' and queued them for approval.'
      }`,
      type: 'success',
      category: 'generation',
      metadata: { campaignId: campaign.id, count: postDocs.length, isDemo },
    });

    const meta = isDemo ? null : getLastGeminiMeta();
    res.status(201).json({
      campaign,
      posts: postDocs,
      isDemo,
      model: isDemo ? 'demo' : meta.modelUsed,
      ...(meta ? meta : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/generate-image', validate(imageSchema), async (req, res, next) => {
  try {
    const img = await generateImageAsset(req.body);
    const asset = await MediaAssetModel.createMediaAsset({
      userId: req.user.id,
      type: 'image',
      url: img.url,
      filename: img.filename,
      mimeType: img.mimeType,
      size: img.size,
      prompt: req.body.prompt,
      aspectRatio: req.body.aspectRatio,
      source: 'ai-generated',
      provider: img.provider,
    });

    res.status(201).json({ asset });
  } catch (err) {
    next(err);
  }
});

router.post('/generate-video', validate(videoSchema), async (req, res, next) => {
  try {
    const result = await generateVideoAsset(req.body);
    if (!result.completed) {
      return res.status(202).json({
        pending: true,
        taskId: result.taskId,
        provider: result.provider,
        message: result.message,
      });
    }

    const asset = await MediaAssetModel.createMediaAsset({
      userId: req.user.id,
      type: 'video',
      url: result.url,
      filename: result.filename,
      mimeType: result.mimeType,
      size: result.size,
      prompt: req.body.prompt,
      aspectRatio: req.body.aspectRatio,
      source: 'ai-generated',
      provider: result.provider,
    });

    res.status(201).json({ asset });
  } catch (err) {
    next(err);
  }
});

router.post('/video-concepts', validate(conceptSchema), async (req, res, next) => {
  try {
    const concepts = await generateVideoConceptsWithGemini(req.body);
    res.json({ concepts });
  } catch (err) {
    next(err);
  }
});

export default router;
