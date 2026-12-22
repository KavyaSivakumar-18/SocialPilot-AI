import cron from 'node-cron';
import env from '../config/env.js';
import { isDbConnected } from '../config/db.js';
import * as PostModel from '../models/Post.js';
import * as CampaignModel from '../models/Campaign.js';
import * as SocialAccountModel from '../models/SocialAccount.js';
import * as UserModel from '../models/User.js';
import * as PublishingHistoryModel from '../models/PublishingHistory.js';
import { decryptToken } from '../utils/crypto.js';
import { publishToFacebook, publishToInstagram } from './metaPublishService.js';
import { createNotification } from './notificationService.js';

let cronTask = null;
let workerBusy = false;

function isTemporaryError(message = '') {
  const m = String(message).toLowerCase();
  return (
    m.includes('timeout') ||
    m.includes('network') ||
    m.includes('econnreset') ||
    m.includes('rate limit') ||
    m.includes('temporarily') ||
    m.includes('502') ||
    m.includes('503') ||
    m.includes('504')
  );
}

/**
 * Atomically claims and publishes a single due approved post using PostgreSQL UPDATE ... RETURNING.
 */
async function processSinglePost(postId) {
  const post = await PostModel.claimPostForPublishing(postId);
  if (!post) return;

  // Respect paused/cancelled campaigns
  if (post.campaignId) {
    const campaign = await CampaignModel.findById(post.campaignId);
    if (campaign && ['Paused', 'Cancelled'].includes(campaign.status)) {
      await PostModel.updatePost(post.id, null, { status: 'Scheduled', lockedAt: null });
      return;
    }
  }

  const user = await UserModel.findById(post.userId);
  if (!user) {
    await PostModel.updatePost(post.id, null, {
      status: 'Failed',
      errorMessage: 'Owning user not found.',
      lockedAt: null,
    });
    return;
  }

  const platformPostIds = { ...(post.platformPostIds || {}) };
  const platformResponses = { ...(post.platformResponses || {}) };
  const errors = [];
  let usedDemoMock = false;

  for (const platform of post.platforms || []) {
    if (platformPostIds[platform]) continue;

    try {
      const account = await SocialAccountModel.findActiveForPlatform(post.userId, platform, {
        includeToken: true,
      });

      if (!account) {
        throw new Error(
          `No active ${platform} account connected. Connect an account in Social Accounts${
            user.demoMode ? ' (or add Demo Accounts in Demo Mode).' : '.'
          }`
        );
      }

      if (
        account.tokenExpiresAt &&
        new Date(account.tokenExpiresAt).getTime() < Date.now() &&
        !account.isDemo
      ) {
        throw new Error(
          `Your ${platform} access token has expired. Reconnect via Meta OAuth in Social Accounts.`
        );
      }

      // Clearly labelled mock publishing ONLY when BOTH user demoMode AND account isDemo are true
      if (account.isDemo) {
        if (!user.demoMode || !env.allowDemoMode) {
          throw new Error(
            `Cannot publish to demo ${platform} account while Demo Mode is disabled.`
          );
        }
        usedDemoMock = true;
        const mockId = `DEMO_${platform.toUpperCase()}_${Date.now()}`;
        platformPostIds[platform] = mockId;
        platformResponses[platform] = {
          demo: true,
          note: 'Simulated mock publish in Demo Mode. No real post was sent to Meta.',
          simulatedAt: new Date().toISOString(),
          id: mockId,
        };
        await PublishingHistoryModel.recordHistory({
          userId: post.userId,
          postId: post.id,
          platform,
          status: 'demo',
          platformPostId: mockId,
          response: platformResponses[platform],
        });
        continue;
      }

      // Real official Meta Graph API publishing
      const accessToken = decryptToken(account.encryptedAccessToken);
      const result =
        platform === 'instagram'
          ? await publishToInstagram({ account, accessToken, post })
          : await publishToFacebook({ account, accessToken, post });

      platformPostIds[platform] = result.platformPostId;
      platformResponses[platform] = result.raw;

      await PublishingHistoryModel.recordHistory({
        userId: post.userId,
        postId: post.id,
        platform,
        status: 'success',
        platformPostId: result.platformPostId,
        response: result.raw,
      });
    } catch (err) {
      const msg = err.message || `${platform} publishing failed.`;
      errors.push(`${platform}: ${msg}`);
      await PublishingHistoryModel.recordHistory({
        userId: post.userId,
        postId: post.id,
        platform,
        status: 'failed',
        error: msg,
      });
    }
  }

  if (errors.length === 0) {
    await PostModel.updatePost(post.id, null, {
      platformPostIds,
      platformResponses,
      lockedAt: null,
      status: 'Published',
      publishedAt: new Date(),
      errorMessage: '',
      nextRetryAt: null,
      isDemo: usedDemoMock ? true : post.isDemo,
    });

    await createNotification({
      userId: post.userId,
      title: usedDemoMock ? 'Post Published (DEMO)' : 'Post Published',
      message: `${usedDemoMock ? '[DEMO MOCK] ' : ''}"${
        post.title || post.caption.slice(0, 40)
      }" published to ${(post.platforms || []).join(', ')}.`,
      type: 'success',
      category: 'publishing',
      metadata: { postId: post.id, isDemo: usedDemoMock },
    });
  } else {
    const joinedError = errors.join(' | ');
    const canRetry =
      isTemporaryError(joinedError) && (post.retryCount || 0) < env.publishMaxRetries;

    if (canRetry) {
      const retryCount = (post.retryCount || 0) + 1;
      const delayMinutes = Math.pow(2, retryCount) * 2;
      await PostModel.updatePost(post.id, null, {
        platformPostIds,
        platformResponses,
        lockedAt: null,
        errorMessage: joinedError,
        retryCount,
        status: 'Scheduled',
        nextRetryAt: new Date(Date.now() + delayMinutes * 60 * 1000),
      });

      await createNotification({
        userId: post.userId,
        title: 'Publishing Retry Scheduled',
        message: `Temporary error for "${
          post.title || post.caption.slice(0, 40)
        }". Retry #${retryCount} in ${delayMinutes} min.`,
        type: 'warning',
        category: 'failure',
        metadata: { postId: post.id, error: joinedError },
      });
    } else {
      await PostModel.updatePost(post.id, null, {
        platformPostIds,
        platformResponses,
        lockedAt: null,
        errorMessage: joinedError,
        status: 'Failed',
        nextRetryAt: null,
      });

      await createNotification({
        userId: post.userId,
        title: 'Publishing Failed',
        message: `"${post.title || post.caption.slice(0, 40)}" failed: ${joinedError}`,
        type: 'error',
        category: 'failure',
        metadata: { postId: post.id, error: joinedError },
      });
    }
  }
}

export async function publishPostNow(postId) {
  await processSinglePost(postId);
  return PostModel.findById(postId);
}

export async function runPublishingTick() {
  if (workerBusy || !isDbConnected()) return;
  workerBusy = true;
  try {
    await PostModel.recoverStaleLocks(env.publishLockTimeoutMinutes);
    const dueIds = await PostModel.listDuePostIds(10);
    for (const id of dueIds) {
      await processSinglePost(id);
    }
  } catch (err) {
    console.error('[PublishingEngine] Tick error:', err.message);
  } finally {
    workerBusy = false;
  }
}

export function startPublishingEngine() {
  if (!env.schedulerEnabled) {
    console.log('[PublishingEngine] Disabled via SCHEDULER_ENABLED=false');
    return;
  }
  if (cronTask) return;
  cronTask = cron.schedule(env.schedulerCron, () => {
    runPublishingTick();
  });
  console.log(`[PublishingEngine] Started with cron "${env.schedulerCron}"`);
}

export function stopPublishingEngine() {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }
}
