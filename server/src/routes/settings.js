import express from 'express';
import { z } from 'zod';
import env, {
  isGeminiConfigured,
  isImageApiConfigured,
  isMetaOAuthConfigured,
  isVideoApiConfigured,
} from '../config/env.js';
import { isDbConnected } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as UserModel from '../models/User.js';

const router = express.Router();
router.use(requireAuth);

const profileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  defaultTimezone: z.string().min(1).max(80).optional(),
  demoMode: z.boolean().optional(),
});

router.get('/status', (_req, res) => {
  res.json({
    dbConnected: isDbConnected(),
    dbEngine: 'PostgreSQL',
    dbName: env.db.database,
    geminiConfigured: isGeminiConfigured(),
    imageApiConfigured: isImageApiConfigured(),
    imageProvider: env.imageApiProvider,
    imageModel: env.imageApiProvider === 'openai' ? env.openaiImageModel : env.geminiImagenModel,
    imageVertexOnlyWarning:
      env.imageApiProvider === 'gemini' && !String(env.geminiImagenModel || '').startsWith('gemini-'),
    videoApiConfigured: isVideoApiConfigured(),
    videoProvider: env.videoApiProvider || null,
    metaOAuthConfigured: isMetaOAuthConfigured(),
    schedulerEnabled: env.schedulerEnabled,
  });
});

router.patch('/profile', validate(profileSchema), async (req, res, next) => {
  try {
    const user = await UserModel.updateProfile(req.user.id, {
      name: req.body.name,
      defaultTimezone: req.body.defaultTimezone,
      demoMode:
        req.body.demoMode !== undefined
          ? env.allowDemoMode
            ? req.body.demoMode
            : false
          : undefined,
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
