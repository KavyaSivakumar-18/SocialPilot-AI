import { GoogleGenAI } from '@google/genai';
import env, { isGeminiConfigured } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { filterUniquePosts } from '../utils/dedupe.js';
import { classifyGeminiError, executeWithGeminiRetry } from '../utils/geminiRetry.js';

let cachedClient = null;
let cachedKey = '';

function getGeminiClient() {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'GEMINI_API_KEY is not configured in server/.env. Add your Google Gemini API key on the backend to use AI generation.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  if (!cachedClient || cachedKey !== env.geminiApiKey) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
    cachedKey = env.geminiApiKey;
  }
  return cachedClient;
}

function cleanJsonString(rawText) {
  return String(rawText || '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
}

function extractJsonArray(rawText) {
  const cleaned = cleanJsonString(rawText);
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : parsed.items || parsed.posts || parsed.ideas || [];
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new AppError('Gemini returned an unexpected format. Please retry generation.', 502);
  }
}

function extractJsonObject(rawText) {
  const cleaned = cleanJsonString(rawText);
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === 'object') return parsed[0];
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
  }
  throw new AppError('Gemini returned an unexpected JSON object. Please retry generation.', 502);
}

let lastMeta = {
  modelUsed: env.geminiModel,
  primaryModel: env.geminiModel,
  fallbackUsed: false,
  attempts: 1,
};

export function getLastGeminiMeta() {
  return { ...lastMeta };
}

function mapGeminiError(err) {
  if (err instanceof AppError) return err;
  const info = err?.geminiInfo || classifyGeminiError(err);
  const model = err?.modelAttempted || env.geminiModel;

  if (info.kind === 'AUTH_INVALID') {
    return new AppError(
      'Gemini API key is invalid. Verify GEMINI_API_KEY in server/.env.',
      401,
      'GEMINI_AUTH_ERROR',
      { retryable: false }
    );
  }
  if (info.kind === 'PERMISSION_DENIED') {
    return new AppError(
      'Gemini API permission denied for this key/project.',
      403,
      'GEMINI_PERMISSION_ERROR',
      { retryable: false }
    );
  }
  if (info.kind === 'INVALID_REQUEST') {
    return new AppError(
      'Invalid request sent to Gemini API. Check your prompt and try again.',
      400,
      'GEMINI_INVALID_REQUEST',
      { retryable: false }
    );
  }
  if (info.kind === 'MODEL_NOT_FOUND') {
    return new AppError(
      `Gemini model "${model}" is not available for your API key. Update GEMINI_MODEL in server/.env (recommended: gemini-3.5-flash-lite).`,
      404,
      'GEMINI_MODEL_ERROR',
      { retryable: false }
    );
  }
  if (info.kind === 'QUOTA_BILLING_REQUIRED') {
    return new AppError(
      `Gemini quota/billing limit reached for "${model}". Check your Google AI Studio plan and billing details.`,
      429,
      'GEMINI_QUOTA_EXCEEDED',
      { retryable: false }
    );
  }
  if (info.kind === 'RATE_LIMITED') {
    return new AppError(
      'Gemini is temporarily rate-limiting requests. Your prompt is preserved — please retry in a moment.',
      429,
      'GEMINI_TEMPORARILY_UNAVAILABLE',
      { retryable: true, details: { modelAttempted: model, kind: info.kind } }
    );
  }
  if (info.kind === 'HIGH_DEMAND_503' || info.kind === 'SERVER_ERROR' || info.kind === 'TIMEOUT' || info.kind === 'NETWORK_ERROR') {
    return new AppError(
      'Google Gemini is temporarily busy or experiencing high demand. Your prompt has been saved — please click Retry in a few seconds.',
      503,
      'GEMINI_TEMPORARILY_UNAVAILABLE',
      { retryable: true, details: { modelAttempted: model, kind: info.kind } }
    );
  }
  return new AppError(
    `Gemini API request failed: ${String(err?.message || 'Unknown error').slice(0, 220)}`,
    502,
    'GEMINI_API_ERROR',
    { retryable: false }
  );
}

async function callGemini(
  prompt,
  { responseMimeType = 'application/json', temperature = 0.85, operation = 'text-generation' } = {}
) {
  const ai = getGeminiClient();
  try {
    const exec = await executeWithGeminiRetry({
      operation,
      primaryModel: env.geminiModel,
      fallbackModels: env.geminiFallbackModels,
      maxAttempts: env.geminiMaxRetries,
      timeoutMs: env.geminiRequestTimeoutMs,
      baseDelayMs: 1000,
      fn: async (model) => {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature,
            topP: 0.95,
            responseMimeType,
          },
        });
        const text = response?.text || '';
        if (!text.trim()) {
          throw new AppError('Gemini API returned an empty response.', 502, 'GEMINI_EMPTY_RESPONSE', {
            retryable: true,
          });
        }
        return text;
      },
    });
    lastMeta = {
      modelUsed: exec.modelUsed,
      primaryModel: exec.primaryModel,
      fallbackUsed: exec.fallbackUsed,
      attempts: exec.attempts,
    };
    return exec.result;
  } catch (err) {
    throw mapGeminiError(err);
  }
}

function normalizeHashtags(raw, limit = 30) {
  const list = Array.isArray(raw)
    ? raw
    : String(raw || '')
        .split(/[\s,]+/)
        .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = String(item).trim().replace(/[^\p{L}\p{N}_#]/gu, '');
    if (!clean) continue;
    const tag = clean.startsWith('#') ? clean : `#${clean}`;
    const key = tag.toLowerCase();
    if (seen.has(key) || tag === '#') continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= limit) break;
  }
  return out;
}

function normalizePostItem(item, defaults = {}) {
  return {
    title: String(item.title || '').trim() || `${defaults.brandName || 'Social'} Post`,
    caption: String(item.caption || '').trim(),
    description: String(item.description || '').trim(),
    hashtags: normalizeHashtags(item.hashtags, 20),
    callToAction: String(item.callToAction || item.cta || '').trim(),
    imagePrompt: String(item.imagePrompt || '').trim(),
    videoPrompt: String(item.videoPrompt || '').trim(),
  };
}

/**
 * Lightweight connectivity check against the configured Gemini model using @google/genai.
 */
export async function testGeminiConnection() {
  const reply = await callGemini('Reply with the single word OK.', {
    responseMimeType: 'text/plain',
    temperature: 0,
  });
  return {
    connected: true,
    model: lastMeta.modelUsed,
    primaryModel: lastMeta.primaryModel,
    fallbackUsed: lastMeta.fallbackUsed,
    reply: reply.trim().slice(0, 40),
  };
}

/**
 * 1. Generate social media captions.
 */
export async function generateCaptionsWithGemini({
  topic,
  brandName = '',
  platform = 'instagram',
  tone = 'Friendly & Engaging',
  language = 'English',
  count = 5,
}) {
  const safeCount = Math.max(1, Math.min(Number(count) || 5, 15));
  const prompt = `You are a senior social media copywriter. Generate EXACTLY ${safeCount} UNIQUE, scroll-stopping ${platform} captions.

Topic: ${topic}
${brandName ? `Brand: ${brandName}\n` : ''}Tone of Voice: ${tone}
Language: ${language}

Return ONLY a valid JSON array of ${safeCount} objects, each with:
- "caption": complete ready-to-post caption (vary length, hooks, and emojis naturally)
- "hook": short opening hook summary (max 60 chars)
- "callToAction": clear single-sentence CTA`;

  const raw = await callGemini(prompt);
  const parsed = extractJsonArray(raw);
  return parsed
    .map((item) => ({
      caption: String(item.caption || '').trim(),
      hook: String(item.hook || '').trim(),
      callToAction: String(item.callToAction || item.cta || '').trim(),
    }))
    .filter((item) => item.caption.length > 0);
}

/**
 * 2. Generate categorized hashtags.
 */
export async function generateHashtagsWithGemini({
  topic,
  industry = '',
  brandName = '',
  platform = 'instagram',
  count = 15,
}) {
  const safeCount = Math.max(5, Math.min(Number(count) || 15, 30));
  const prompt = `You are a social media growth strategist. Generate ${safeCount} relevant, high-performing hashtags for ${platform}.

Topic: ${topic}
${industry ? `Industry / Niche: ${industry}\n` : ''}${brandName ? `Brand: ${brandName}\n` : ''}
Return ONLY a valid JSON object with these keys:
- "broad": array of popular discovery hashtags (each starting with #)
- "niche": array of targeted niche/community hashtags (each starting with #)
- "branded": array of creative campaign/brand hashtags (each starting with #)
Total hashtags across all groups should be approximately ${safeCount}.`;

  const raw = await callGemini(prompt, { temperature: 0.7 });
  const obj = extractJsonObject(raw);
  const broad = normalizeHashtags(obj.broad, 15);
  const niche = normalizeHashtags(obj.niche, 15);
  const branded = normalizeHashtags(obj.branded, 10);
  const all = normalizeHashtags([...broad, ...niche, ...branded], safeCount);
  return { broad, niche, branded, all };
}

/**
 * 3. Generate content ideas.
 */
export async function generateContentIdeasWithGemini({
  topic,
  industry = '',
  targetAudience = '',
  platform = 'both',
  language = 'English',
  count = 8,
}) {
  const safeCount = Math.max(3, Math.min(Number(count) || 8, 20));
  const prompt = `You are a creative social media strategist. Generate EXACTLY ${safeCount} original, actionable social media content ideas.

Topic: ${topic}
${industry ? `Industry: ${industry}\n` : ''}${targetAudience ? `Target Audience: ${targetAudience}\n` : ''}Platforms: ${platform}
Language: ${language}

Return ONLY a valid JSON array of ${safeCount} objects, each with:
- "title": catchy content idea title
- "format": recommended format (e.g., Carousel, Reel, Single Image, Poll, Story, Video)
- "angle": brief strategic angle or why it resonates (1-2 sentences)
- "hook": attention-grabbing opening line
- "goal": Engagement, Awareness, Education, or Conversion`;

  const raw = await callGemini(prompt);
  const parsed = extractJsonArray(raw);
  return parsed
    .map((item) => ({
      title: String(item.title || '').trim(),
      format: String(item.format || 'Post').trim(),
      angle: String(item.angle || '').trim(),
      hook: String(item.hook || '').trim(),
      goal: String(item.goal || 'Engagement').trim(),
    }))
    .filter((item) => item.title.length > 0);
}

/**
 * 4. Generate tailored Instagram post content.
 */
export async function generateInstagramPostWithGemini({
  topic,
  brandName = '',
  targetAudience = '',
  tone = 'Friendly & Visual',
  language = 'English',
  contentType = 'Promotional posts',
}) {
  const prompt = `Create 1 high-converting Instagram post optimized for saves, shares, and engagement.

Topic: ${topic}
${brandName ? `Brand: ${brandName}\n` : ''}${targetAudience ? `Target Audience: ${targetAudience}\n` : ''}Content Type: ${contentType}
Tone: ${tone}
Language: ${language}

Return ONLY a valid JSON object with:
- "title": punchy internal post title
- "caption": engaging Instagram caption with strong first-line hook, short readable paragraphs, and natural emojis
- "hashtags": array of 10-15 targeted Instagram hashtags (each starting with #)
- "callToAction": clear Instagram CTA (save/comment/link in bio)
- "imagePrompt": detailed visual prompt for AI image generation (no text overlays)
- "videoPrompt": 5-10s Instagram Reel idea prompt with camera motion and mood`;

  const raw = await callGemini(prompt);
  const obj = extractJsonObject(raw);
  return normalizePostItem(obj, { brandName: brandName || 'Instagram' });
}

/**
 * 5. Generate tailored Facebook post content.
 */
export async function generateFacebookPostWithGemini({
  topic,
  brandName = '',
  targetAudience = '',
  tone = 'Conversational & Clear',
  language = 'English',
  contentType = 'Promotional posts',
}) {
  const prompt = `Create 1 high-performing Facebook Page post optimized for comments, shares, and link clicks.

Topic: ${topic}
${brandName ? `Brand: ${brandName}\n` : ''}${targetAudience ? `Target Audience: ${targetAudience}\n` : ''}Content Type: ${contentType}
Tone: ${tone}
Language: ${language}

Return ONLY a valid JSON object with:
- "title": clear headline for the Facebook post
- "caption": conversational Facebook post body ending with a question or clear CTA
- "description": concise supporting summary / link-preview description
- "hashtags": array of 3-6 focused Facebook hashtags (each starting with #)
- "callToAction": direct single-sentence CTA
- "imagePrompt": detailed landscape (16:9) visual prompt for AI image generation (no text overlays)
- "videoPrompt": short 10-15s Facebook video concept prompt`;

  const raw = await callGemini(prompt);
  const obj = extractJsonObject(raw);
  return normalizePostItem(obj, { brandName: brandName || 'Facebook' });
}

/**
 * 6. Generate up to 100 unique social media posts in deduplicated batches using @google/genai.
 */
export async function generateBulkPostsWithGemini({
  brandName,
  industry,
  topic,
  targetAudience,
  language,
  contentType,
  count,
  tone,
  platforms,
  existingCaptions = [],
}) {
  const targetCount = Math.max(1, Math.min(Number(count) || 1, 100));
  const collected = [];
  const seenCaptions = existingCaptions.slice();
  const BATCH_SIZE = 10;
  let attempts = 0;
  const maxAttempts = Math.ceil(targetCount / BATCH_SIZE) + 4;

  while (collected.length < targetCount && attempts < maxAttempts) {
    attempts += 1;
    const remaining = targetCount - collected.length;
    const askCount = Math.min(BATCH_SIZE, remaining);
    const recentTitles = collected.slice(-15).map((p) => `- ${p.title}`).join('\n');

    const prompt = `You are a senior social media strategist. Generate EXACTLY ${askCount} UNIQUE, non-repetitive social media posts as a strict JSON array.

Brand / Business: ${brandName}
Industry / Niche: ${industry}
Topic / Goal: ${topic}
Target Audience: ${targetAudience}
Language: ${language}
Content Type: ${contentType}
Tone of Voice: ${tone}
Target Platforms: ${platforms.join(', ')}
Batch number: ${attempts}

${
  recentTitles
    ? `Already created titles (DO NOT repeat these angles, hooks, or phrasings):\n${recentTitles}\n`
    : ''
}
Requirements:
- Return ONLY a valid JSON array of ${askCount} objects.
- Every object MUST have these keys:
  - "title": short punchy post title (max 80 chars)
  - "caption": engaging ready-to-publish caption tailored to ${platforms.join(' and ')}
  - "description": concise supporting summary or Facebook description
  - "hashtags": array of 6-10 relevant hashtags starting with #
  - "callToAction": clear single-sentence CTA
  - "imagePrompt": detailed visual prompt for AI image generation (lighting, composition, style, no text overlays)
  - "videoPrompt": short 5-10s vertical Reel/video storyboard prompt (camera motion, scene, mood)
- Vary hooks, storytelling styles, formats, questions, and examples so zero captions are duplicates or near-duplicates.`;

    const raw = await callGemini(prompt, { temperature: 0.9 });
    const parsed = extractJsonArray(raw);
    const normalized = parsed
      .map((item) => normalizePostItem(item, { brandName }))
      .filter((item) => item.caption.length > 10);

    const unique = filterUniquePosts(normalized, seenCaptions);
    for (const u of unique) {
      if (collected.length >= targetCount) break;
      collected.push(u);
      seenCaptions.push(u.caption);
    }
  }

  if (collected.length === 0) {
    throw new AppError('Could not generate unique posts. Please refine your prompt and retry.', 502);
  }

  return collected;
}

/**
 * 7. Generate a fresh regenerated variation of an existing post.
 */
export async function regenerateSinglePostWithGemini(post) {
  const prompt = `Rewrite and improve this social media post into a FRESH, completely different variation. Do NOT reuse the same opening sentence.

Current Title: ${post.title}
Current Caption: ${post.caption}
Content Type: ${post.contentType}
Tone: ${post.tone}
Language: ${post.language}
Platforms: ${(post.platforms || []).join(', ')}

Return ONLY a JSON array containing 1 object with keys: title, caption, description, hashtags (array), callToAction, imagePrompt, videoPrompt.`;

  const raw = await callGemini(prompt, { temperature: 0.95 });
  const parsed = extractJsonArray(raw);
  const first = parsed[0];
  if (!first || !first.caption) {
    throw new AppError('Failed to regenerate post content.', 502);
  }
  return normalizePostItem(first, { brandName: post.title || 'Post' });
}

/**
 * Generates Reels/short promotional video concepts using Gemini API.
 */
export async function generateVideoConceptsWithGemini({ topic, aspectRatio = '9:16' }) {
  const prompt = `Generate 4 creative short-form video / Reels concepts for the topic: "${topic}" (format ${aspectRatio}).
Return ONLY a valid JSON array of 4 objects, each with keys:
- "title": catchy concept title
- "hook": first 3-second attention hook
- "script": concise 15-30s shot outline
- "visualPrompt": detailed AI text-to-video prompt for a 5-10s key scene`;

  const raw = await callGemini(prompt);
  return extractJsonArray(raw);
}

/**
 * Clearly labelled Demo Mode template generator (used ONLY when explicitly opted in via Demo Mode).
 */
export function generateDemoTemplatePosts({
  brandName,
  industry,
  topic,
  targetAudience,
  contentType,
  tone,
  count,
}) {
  const themes = [
    'Spotlight', 'Myth Buster', 'Quick Hack', 'Storytime', 'Checklist',
    'Behind the Scenes', 'Deep Dive', 'Hot Take', 'FAQ', 'Poll',
    'Case Study', 'Mini Guide', 'Reminder', 'Trend Watch', 'Comparison',
    'Pro Tip', 'Mistake to Avoid', 'Step-by-Step', 'Resource Drop', 'Milestone',
  ];
  const openers = [
    'Stop guessing and start winning with',
    'Unpopular opinion:',
    'Ever wondered why leaders prioritize',
    'Your Monday shortcut to better',
    'The secret nobody shares about',
    'We tested ten ways to improve',
    'Small daily habits transform',
    'What actually moves the needle on',
    'Read this before your next move on',
    'Here is our honest playbook for',
    'Five seconds of clarity around',
    'Built specifically to simplify',
  ];
  const bodies = [
    'Focus on consistency, remove friction, and measure what delights your buyers.',
    'One smart tweak beats hours of random effort every single week.',
    'Real momentum comes from clarity, timing, and showing up with value.',
    'Quality storytelling turns casual scrollers into loyal brand advocates.',
    'Map your goals backwards from the outcome customers actually care about.',
    'Simplify the message, sharpen the visual, and invite real conversation.',
    'Audit your weak spot first—small fixes unlock disproportionate growth.',
    'Great execution beats loud hype nine times out of ten.',
    'Test fast, listen closely to feedback, and double down on winners.',
    'Keep the promise clear so people know immediately why it matters.',
  ];
  const formats = [
    'Carousel slide idea', 'Single photo highlight', 'Short Reel hook',
    'Infographic breakdown', 'Quote card concept', 'Side-by-side frame',
    'Text-on-screen clip', 'Voiceover story', 'Listicle graphic', 'Community question',
  ];
  const ctas = [
    'Save this for later and tag a teammate!',
    'Comment YES if you want the full breakdown.',
    'Visit our profile link to claim your spot.',
    'Share your favorite tip in the replies!',
    'DM us to chat about your goals.',
    'Follow for fresh weekly playbooks.',
    'Hit bookmark so you never lose this.',
    'Vote A or B in the comments below!',
    'Double tap if this resonated today.',
    'Send this to someone building right now.',
  ];

  const cleanTag = (s) =>
    `#${String(s || 'brand')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 22)}`;

  const total = Math.max(1, Math.min(Number(count) || 1, 100));
  const posts = [];

  for (let i = 0; i < total; i += 1) {
    const theme = themes[i % themes.length];
    const opener = openers[(i * 7 + Math.floor(i / 2)) % openers.length];
    const body = bodies[(i * 3 + Math.floor(i / 4)) % bodies.length];
    const format = formats[(i * 5 + Math.floor(i / 3)) % formats.length];
    const cta = ctas[(i * 11) % ctas.length];
    const n = i + 1;

    posts.push({
      title: `[DEMO #${n}] ${theme}: ${brandName} (${format})`,
      caption: `[DEMO #${n}] ${opener} ${topic} — Edition ${n}.\n\n${theme} (${format}) crafted for ${targetAudience}. ${body}\n\n${brandName} | ${tone} ${contentType}.\n${cta}`,
      description: `Demo draft #${n} (${theme}) for ${brandName} in ${industry}. Connect GEMINI_API_KEY for live Gemini AI copywriting.`,
      hashtags: [
        cleanTag(brandName),
        cleanTag(industry),
        cleanTag(theme),
        '#SocialPilotDemo',
        '#MarketingAutomation',
        `#Post${n}`,
      ],
      callToAction: cta,
      imagePrompt: `${format} commercial visual for ${brandName} (${industry}): ${topic}, ${theme} aesthetic, natural editorial lighting, shot #${n}.`,
      videoPrompt: `6-second vertical 9:16 ${format} video for ${brandName}: highlight ${topic} with smooth camera push-in, ${theme} vibe, scene #${n}.`,
    });
  }

  return posts;
}
