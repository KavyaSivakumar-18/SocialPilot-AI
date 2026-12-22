import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');
dotenv.config({ path: path.resolve(serverRoot, '.env') });

const rawDbPath = process.env.SQLITE_DB_PATH || './database/socialpilot_ai.db';
const resolvedDbPath = path.isAbsolute(rawDbPath)
  ? rawDbPath
  : path.resolve(serverRoot, rawDbPath);

const rawUploadsDir = process.env.UPLOADS_DIR || './uploads';
const resolvedUploadsDir = path.isAbsolute(rawUploadsDir)
  ? rawUploadsDir
  : path.resolve(serverRoot, rawUploadsDir);

const normalizeOrigin = (url) => String(url || '').trim().replace(/\/+$/, '');
const clientUrl = normalizeOrigin(process.env.CLIENT_URL || 'http://localhost:5173');
const serverPublicUrl = normalizeOrigin(process.env.SERVER_PUBLIC_URL || 'http://localhost:5000');
const extraCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl,
  corsOrigins: Array.from(new Set([clientUrl, ...extraCorsOrigins].filter(Boolean))),
  serverPublicUrl,

  sqliteDbPath: resolvedDbPath,
  uploadsDir: resolvedUploadsDir,

  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || '',

  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiFallbackModels: (process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.5-flash,gemini-3.6-flash')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  geminiRequestTimeoutMs: Number(process.env.GEMINI_REQUEST_TIMEOUT_MS) || 30000,
  geminiMaxRetries: Math.min(3, Math.max(1, Number(process.env.GEMINI_MAX_RETRIES) || 3)),

  imageApiProvider: (process.env.IMAGE_API_PROVIDER || 'gemini').toLowerCase(),
  geminiImagenModel: process.env.GEMINI_IMAGEN_MODEL || 'gemini-3.1-flash-image',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiImageModel: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',

  videoApiProvider: (process.env.VIDEO_API_PROVIDER || '').toLowerCase(),
  videoApiKey: process.env.VIDEO_API_KEY || '',
  runwayApiKey: process.env.RUNWAY_API_KEY || '',
  runwayApiUrl: process.env.RUNWAY_API_URL || 'https://api.dev.runwayml.com/v1',
  geminiVeoModel: process.env.GEMINI_VEO_MODEL || 'veo-2.0-generate-001',

  metaAppId: process.env.META_APP_ID || '',
  metaAppSecret: process.env.META_APP_SECRET || '',
  metaRedirectUri:
    process.env.META_REDIRECT_URI || 'http://localhost:5000/api/accounts/meta/callback',
  metaGraphVersion: process.env.META_GRAPH_VERSION || 'v21.0',

  schedulerEnabled: process.env.SCHEDULER_ENABLED !== 'false',
  schedulerCron: process.env.SCHEDULER_CRON || '* * * * *',
  publishMaxRetries: Number(process.env.PUBLISH_MAX_RETRIES) || 3,
  publishLockTimeoutMinutes: Number(process.env.PUBLISH_LOCK_TIMEOUT_MINUTES) || 10,
  allowDemoMode: process.env.ALLOW_DEMO_MODE !== 'false',
};

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey && env.geminiApiKey.trim());
}

export function isImageApiConfigured() {
  if (env.imageApiProvider === 'openai') {
    return Boolean(env.openaiApiKey && env.openaiApiKey.trim());
  }
  return Boolean(env.geminiApiKey && env.geminiApiKey.trim());
}

export function isVideoApiConfigured() {
  if (env.videoApiProvider === 'runway') {
    return Boolean((env.runwayApiKey || env.videoApiKey).trim());
  }
  if (env.videoApiProvider === 'veo') {
    return Boolean((env.geminiApiKey || env.videoApiKey).trim());
  }
  return false;
}

export function isMetaOAuthConfigured() {
  return Boolean(env.metaAppId && env.metaAppSecret && env.metaRedirectUri);
}

export default env;
