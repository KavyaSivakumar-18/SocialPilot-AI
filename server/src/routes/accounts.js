import express from 'express';
import env from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import * as SocialAccountModel from '../models/SocialAccount.js';
import * as OAuthStateModel from '../models/OAuthState.js';
import { encryptToken, generateSecureToken } from '../utils/crypto.js';
import {
  buildMetaAuthUrl,
  exchangeCodeForLongLivedToken,
  fetchManagedPagesAndInstagram,
} from '../services/metaOAuthService.js';
import { createNotification } from '../services/notificationService.js';

const router = express.Router();

// Public OAuth callback endpoint (authenticated via one-time CSRF state stored in PostgreSQL)
router.get('/meta/callback', async (req, res) => {
  const redirectBase = `${env.clientUrl.replace(/\/$/, '')}/accounts`;
  try {
    const { code, state, error, error_description } = req.query;
    if (error) {
      return res.redirect(`${redirectBase}?error=${encodeURIComponent(error_description || error)}`);
    }
    if (!code || !state) {
      return res.redirect(`${redirectBase}?error=${encodeURIComponent('Missing OAuth code or state.')}`);
    }

    const stateDoc = await OAuthStateModel.consumeState(String(state));
    if (!stateDoc) {
      return res.redirect(
        `${redirectBase}?error=${encodeURIComponent('Invalid or expired OAuth session. Please try again.')}`
      );
    }

    const { accessToken, expiresAt } = await exchangeCodeForLongLivedToken(String(code));
    const pages = await fetchManagedPagesAndInstagram(accessToken);

    let connectedCount = 0;
    for (const page of pages) {
      if (stateDoc.platform === 'facebook' || stateDoc.platform === 'both') {
        await SocialAccountModel.upsertAccount({
          userId: stateDoc.userId,
          platform: 'facebook',
          accountId: page.id,
          accountName: page.name,
          pageId: page.id,
          pageName: page.name,
          profilePicture: page.picture?.data?.url || '',
          encryptedAccessToken: encryptToken(page.access_token || accessToken),
          tokenExpiresAt: expiresAt,
          accountType: 'PAGE',
          isActive: true,
          isDemo: false,
        });
        connectedCount += 1;
      }

      if (
        (stateDoc.platform === 'instagram' || stateDoc.platform === 'both') &&
        page.instagram_business_account?.id
      ) {
        const ig = page.instagram_business_account;
        await SocialAccountModel.upsertAccount({
          userId: stateDoc.userId,
          platform: 'instagram',
          accountId: ig.id,
          accountName: ig.name || ig.username || page.name,
          username: ig.username || '',
          pageId: page.id,
          pageName: page.name,
          profilePicture: ig.profile_picture_url || '',
          encryptedAccessToken: encryptToken(page.access_token || accessToken),
          tokenExpiresAt: expiresAt,
          accountType: 'BUSINESS',
          isActive: true,
          isDemo: false,
        });
        connectedCount += 1;
      }
    }

    await createNotification({
      userId: stateDoc.userId,
      title: 'Meta Account Connected',
      message: `Connected ${connectedCount} eligible account(s) via official Meta OAuth.`,
      type: 'success',
      category: 'api',
    });

    return res.redirect(`${redirectBase}?connected=${connectedCount}`);
  } catch (err) {
    console.error('[Meta OAuth Callback] Error:', err.message);
    return res.redirect(`${redirectBase}?error=${encodeURIComponent(err.message)}`);
  }
});

// Protected routes below
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const accounts = await SocialAccountModel.listByUser(req.user.id);
    res.json({ accounts });
  } catch (err) {
    next(err);
  }
});

router.get('/meta/auth-url', async (req, res, next) => {
  try {
    const platform = ['instagram', 'facebook'].includes(req.query.platform)
      ? req.query.platform
      : 'both';
    const state = generateSecureToken(24);
    await OAuthStateModel.createState({
      state,
      userId: req.user.id,
      platform,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const authUrl = buildMetaAuthUrl({ state, platform });
    res.json({ authUrl });
  } catch (err) {
    next(err);
  }
});

router.post('/demo/connect', async (req, res, next) => {
  try {
    if (!req.user.demoMode || !env.allowDemoMode) {
      throw new AppError('Enable Demo Mode in Settings before connecting Demo Accounts.', 403);
    }

    const demoAccounts = [
      {
        platform: 'instagram',
        accountId: `demo_ig_${req.user.id}`,
        accountName: 'Demo Instagram Business',
        username: 'socialpilot_demo_ig',
        accountType: 'DEMO_BUSINESS',
      },
      {
        platform: 'facebook',
        accountId: `demo_fb_${req.user.id}`,
        accountName: 'Demo Facebook Page',
        pageId: `demo_fb_${req.user.id}`,
        pageName: 'Demo Facebook Page',
        accountType: 'DEMO_PAGE',
      },
    ];

    for (const acc of demoAccounts) {
      await SocialAccountModel.upsertAccount({
        userId: req.user.id,
        ...acc,
        encryptedAccessToken: encryptToken('DEMO_MODE_NO_REAL_TOKEN'),
        tokenExpiresAt: null,
        isActive: true,
        isDemo: true,
      });
    }

    const accounts = await SocialAccountModel.listByUser(req.user.id);
    res.status(201).json({ accounts });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid account ID.', 400);
    const account = await SocialAccountModel.updateActive(id, req.user.id, Boolean(req.body.isActive));
    if (!account) throw new AppError('Social account not found.', 404);
    res.json({ account });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid account ID.', 400);
    const deleted = await SocialAccountModel.deleteAccount(id, req.user.id);
    if (!deleted) throw new AppError('Social account not found.', 404);
    res.json({ message: 'Account disconnected.' });
  } catch (err) {
    next(err);
  }
});

export default router;
