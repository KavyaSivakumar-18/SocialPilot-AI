import env, { isMetaOAuthConfigured } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const GRAPH_BASE = () => `https://graph.facebook.com/${env.metaGraphVersion}`;

export function buildMetaAuthUrl({ state, platform = 'both' }) {
  if (!isMetaOAuthConfigured()) {
    throw new AppError(
      'Meta OAuth is not configured. Set META_APP_ID, META_APP_SECRET, and META_REDIRECT_URI in server/.env.',
      503,
      'META_OAUTH_NOT_CONFIGURED'
    );
  }

  const scopes =
    platform === 'instagram'
      ? [
          'instagram_basic',
          'instagram_content_publish',
          'instagram_manage_insights',
          'pages_show_list',
          'pages_read_engagement',
        ]
      : [
          'pages_show_list',
          'pages_read_engagement',
          'pages_manage_posts',
          'read_insights',
          'instagram_basic',
          'instagram_content_publish',
          'instagram_manage_insights',
        ];

  const params = new URLSearchParams({
    client_id: env.metaAppId,
    redirect_uri: env.metaRedirectUri,
    state,
    scope: scopes.join(','),
    response_type: 'code',
  });

  return `https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth?${params.toString()}`;
}

export async function exchangeCodeForLongLivedToken(code) {
  const tokenParams = new URLSearchParams({
    client_id: env.metaAppId,
    client_secret: env.metaAppSecret,
    redirect_uri: env.metaRedirectUri,
    code,
  });

  const shortRes = await fetch(`${GRAPH_BASE()}/oauth/access_token?${tokenParams.toString()}`);
  const shortData = await shortRes.json();
  if (!shortRes.ok || !shortData.access_token) {
    throw new AppError(
      shortData?.error?.message || 'Failed to exchange Meta OAuth authorization code.',
      502
    );
  }

  // Exchange for a long-lived user access token (~60 days)
  const longParams = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: env.metaAppId,
    client_secret: env.metaAppSecret,
    fb_exchange_token: shortData.access_token,
  });

  const longRes = await fetch(`${GRAPH_BASE()}/oauth/access_token?${longParams.toString()}`);
  const longData = await longRes.json();
  if (!longRes.ok || !longData.access_token) {
    return {
      accessToken: shortData.access_token,
      expiresAt: shortData.expires_in
        ? new Date(Date.now() + Number(shortData.expires_in) * 1000)
        : null,
    };
  }

  return {
    accessToken: longData.access_token,
    expiresAt: longData.expires_in
      ? new Date(Date.now() + Number(longData.expires_in) * 1000)
      : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
  };
}

/**
 * Fetches eligible Facebook Pages and their linked Instagram Professional accounts.
 */
export async function fetchManagedPagesAndInstagram(userAccessToken) {
  const fields =
    'id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}';
  const url = `${GRAPH_BASE()}/me/accounts?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(
    userAccessToken
  )}`;

  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) {
    throw new AppError(
      data?.error?.message || 'Could not retrieve Facebook Pages from Meta Graph API.',
      502
    );
  }
  return data.data || [];
}
