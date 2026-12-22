import env from '../config/env.js';

const GRAPH_BASE = () => `https://graph.facebook.com/${env.metaGraphVersion}`;

export function formatPostText(post) {
  const parts = [];
  if (post.caption) parts.push(post.caption.trim());
  if (post.hashtags?.length) parts.push(post.hashtags.join(' '));
  return parts.join('\n\n');
}

export function resolvePublicMediaUrl(mediaUrl) {
  if (!mediaUrl) return '';
  if (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://')) return mediaUrl;
  return `${env.serverPublicUrl.replace(/\/$/, '')}${mediaUrl.startsWith('/') ? '' : '/'}${mediaUrl}`;
}

/**
 * Publishes an approved image or video/Reel post to an Instagram Professional account
 * using the official Instagram Graph API.
 */
export async function publishToInstagram({ account, accessToken, post }) {
  const mediaUrl = resolvePublicMediaUrl(post.mediaUrl);
  if (!mediaUrl || post.mediaType === 'none') {
    throw new Error(
      'Instagram API requires a publicly reachable image or video URL attached to the post.'
    );
  }

  const caption = formatPostText(post);
  const isVideo = post.mediaType === 'video';

  // Step 1: Create media container
  const createBody = new URLSearchParams({
    caption,
    access_token: accessToken,
  });

  if (isVideo) {
    createBody.set('media_type', 'REELS');
    createBody.set('video_url', mediaUrl);
  } else {
    createBody.set('image_url', mediaUrl);
  }

  const createRes = await fetch(`${GRAPH_BASE()}/${account.accountId}/media`, {
    method: 'POST',
    body: createBody,
  });
  const createData = await createRes.json();
  if (!createRes.ok || !createData.id) {
    throw new Error(
      createData?.error?.message || `Instagram container creation failed (${createRes.status}).`
    );
  }

  const containerId = createData.id;

  // Step 2: Poll container status for videos before publishing
  if (isVideo) {
    let ready = false;
    for (let i = 0; i < 12; i += 1) {
      await new Promise((r) => setTimeout(r, 5000));
      const statusRes = await fetch(
        `${GRAPH_BASE()}/${containerId}?fields=status_code&access_token=${encodeURIComponent(
          accessToken
        )}`
      );
      const statusData = await statusRes.json();
      if (statusData.status_code === 'FINISHED') {
        ready = true;
        break;
      }
      if (statusData.status_code === 'ERROR') {
        throw new Error('Instagram video container processing failed.');
      }
    }
    if (!ready) {
      throw new Error('Instagram video container timed out while processing.');
    }
  }

  // Step 3: Publish media container
  const pubBody = new URLSearchParams({
    creation_id: containerId,
    access_token: accessToken,
  });
  const pubRes = await fetch(`${GRAPH_BASE()}/${account.accountId}/media_publish`, {
    method: 'POST',
    body: pubBody,
  });
  const pubData = await pubRes.json();
  if (!pubRes.ok || !pubData.id) {
    throw new Error(
      pubData?.error?.message || `Instagram media_publish failed (${pubRes.status}).`
    );
  }

  return {
    platformPostId: String(pubData.id),
    raw: pubData,
  };
}

/**
 * Publishes an approved text, image, or video post to a Facebook Page
 * using the official Facebook Pages Graph API.
 */
export async function publishToFacebook({ account, accessToken, post }) {
  const messageParts = [post.caption?.trim()];
  if (post.description?.trim()) messageParts.push(post.description.trim());
  if (post.hashtags?.length) messageParts.push(post.hashtags.join(' '));
  const message = messageParts.filter(Boolean).join('\n\n');

  const pageId = account.pageId || account.accountId;
  const mediaUrl = resolvePublicMediaUrl(post.mediaUrl);

  let endpoint = `${GRAPH_BASE()}/${pageId}/feed`;
  const body = new URLSearchParams({ access_token: accessToken });

  if (mediaUrl && post.mediaType === 'image') {
    endpoint = `${GRAPH_BASE()}/${pageId}/photos`;
    body.set('url', mediaUrl);
    body.set('caption', message);
  } else if (mediaUrl && post.mediaType === 'video') {
    endpoint = `${GRAPH_BASE()}/${pageId}/videos`;
    body.set('file_url', mediaUrl);
    body.set('description', message);
  } else {
    body.set('message', message);
  }

  const res = await fetch(endpoint, { method: 'POST', body });
  const data = await res.json();
  if (!res.ok || (!data.id && !data.post_id)) {
    throw new Error(
      data?.error?.message || `Facebook Page publish failed (${res.status}).`
    );
  }

  return {
    platformPostId: String(data.post_id || data.id),
    raw: data,
  };
}

/**
 * Fetches live post insights from Meta Graph API (never fakes data).
 */
export async function fetchMetaPostInsights({ platform, platformPostId, accessToken }) {
  if (!platformPostId || !accessToken) return null;

  if (platform === 'instagram') {
    const res = await fetch(
      `${GRAPH_BASE()}/${platformPostId}/insights?metric=impressions,reach,likes,comments&access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const out = {};
    for (const item of data.data || []) {
      const val = item.values?.[0]?.value;
      if (typeof val === 'number') out[item.name] = val;
    }
    return Object.keys(out).length ? out : null;
  }

  const res = await fetch(
    `${GRAPH_BASE()}/${platformPostId}?fields=shares,likes.summary(true),comments.summary(true)&access_token=${encodeURIComponent(
      accessToken
    )}`
  );
  if (!res.ok) return null;
  const data = await res.json();
  return {
    likes: data?.likes?.summary?.total_count ?? null,
    comments: data?.comments?.summary?.total_count ?? null,
    shares: data?.shares?.count ?? null,
  };
}
