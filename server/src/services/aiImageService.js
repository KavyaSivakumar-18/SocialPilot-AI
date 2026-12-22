import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import env, { isImageApiConfigured } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { IMAGES_DIR } from '../middleware/upload.js';
import { classifyGeminiError, executeWithGeminiRetry } from '../utils/geminiRetry.js';

function aspectToOpenAISize(aspectRatio) {
  switch (aspectRatio) {
    case '9:16':
    case '4:5':
      return '1024x1536';
    case '16:9':
      return '1536x1024';
    default:
      return '1024x1024';
  }
}

/**
 * Generates an image via Google AI Studio using the official @google/genai SDK
 * and `ai.models.generateContent` (no Vertex AI / service account required).
 */
async function generateWithGemini({ prompt, aspectRatio }) {
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
  const validRatio = ['1:1', '3:4', '4:3', '9:16', '16:9'].includes(aspectRatio)
    ? aspectRatio
    : aspectRatio === '4:5'
    ? '3:4'
    : '1:1';

  const model = String(env.geminiImagenModel || '').trim() || 'gemini-3.1-flash-image';

  try {
    const exec = await executeWithGeminiRetry({
      operation: 'image-generation',
      primaryModel: model,
      fallbackModels: [], // Never silently switch image models
      maxAttempts: env.geminiMaxRetries,
      timeoutMs: Math.max(env.geminiRequestTimeoutMs, 45000),
      baseDelayMs: 1200,
      fn: async (targetModel) => {
        const response = await ai.models.generateContent({
          model: targetModel,
          contents: `Create a high-quality social media marketing image (${validRatio} aspect ratio, no overlaid text unless requested): ${prompt}`,
          config: {
            responseModalities: ['IMAGE'],
          },
        });

        const parts = response?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p?.inlineData?.data);
        if (!imgPart) {
          throw new AppError(
            `Model "${targetModel}" did not return image data. Try refining your prompt.`,
            502,
            'IMAGE_API_EMPTY',
            { retryable: false }
          );
        }

        return {
          buffer: Buffer.from(imgPart.inlineData.data, 'base64'),
          mimeType: imgPart.inlineData.mimeType || 'image/png',
          provider: targetModel,
        };
      },
    });
    return exec.result;
  } catch (err) {
    if (err instanceof AppError) throw err;
    const info = err?.geminiInfo || classifyGeminiError(err);

    if (info.kind === 'QUOTA_BILLING_REQUIRED') {
      throw new AppError(
        `Google AI Studio quota/billing limit reached (HTTP 429) for "${model}". Your API key is valid and connected, but Google's free tier grants 0 image-generation quota for Gemini image models. Enable billing in Google AI Studio, configure OPENAI_API_KEY, or upload images manually.`,
        429,
        'IMAGE_QUOTA_EXCEEDED',
        { retryable: false, details: { model, kind: info.kind } }
      );
    }
    if (info.kind === 'AUTH_INVALID') {
      throw new AppError(
        'Gemini API key is invalid. Verify GEMINI_API_KEY in server/.env.',
        401,
        'IMAGE_AUTH_ERROR',
        { retryable: false }
      );
    }
    if (info.kind === 'PERMISSION_DENIED') {
      throw new AppError(
        `Permission denied for image model "${model}". Check API key permissions in Google AI Studio.`,
        403,
        'IMAGE_PERMISSION_ERROR',
        { retryable: false }
      );
    }
    if (info.kind === 'MODEL_NOT_FOUND') {
      throw new AppError(
        `Image model "${model}" is not supported for your API key. Update GEMINI_IMAGEN_MODEL in server/.env (e.g., gemini-3.1-flash-image).`,
        404,
        'IMAGE_MODEL_ERROR',
        { retryable: false }
      );
    }
    if (info.kind === 'INVALID_REQUEST') {
      throw new AppError(
        'Invalid image generation request. Refine your prompt and try again.',
        400,
        'IMAGE_INVALID_REQUEST',
        { retryable: false }
      );
    }
    if (info.retryable) {
      throw new AppError(
        'Gemini image generation is temporarily busy. Your prompt is preserved — please click Retry.',
        503,
        'IMAGE_TEMPORARILY_UNAVAILABLE',
        { retryable: true, details: { model, kind: info.kind } }
      );
    }
    throw new AppError(
      `Gemini image generation failed: ${String(err?.message || 'Unknown error').slice(0, 220)}`,
      502,
      'IMAGE_API_ERROR',
      { retryable: false }
    );
  }
}

async function generateWithOpenAI({ prompt, aspectRatio }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: env.openaiImageModel,
        prompt,
        size: aspectToOpenAISize(aspectRatio),
        n: 1,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const retryable = response.status === 503 || response.status === 500 || response.status === 504;
      throw new AppError(
        `OpenAI Image API failed (${response.status}): ${errText.slice(0, 220) || response.statusText}`,
        retryable ? 503 : response.status,
        'IMAGE_API_ERROR',
        { retryable }
      );
    }

    const data = await response.json();
    const item = data?.data?.[0];
    if (item?.b64_json) {
      return {
        buffer: Buffer.from(item.b64_json, 'base64'),
        mimeType: 'image/png',
        provider: 'openai',
      };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url);
      const arr = await imgRes.arrayBuffer();
      return {
        buffer: Buffer.from(arr),
        mimeType: imgRes.headers.get('content-type') || 'image/png',
        provider: 'openai',
      };
    }
    throw new AppError('OpenAI Image API returned an empty response.', 502, 'IMAGE_API_EMPTY');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Generates an image using the configured REAL image generation API and saves it to /uploads/images.
 * Retries happen strictly before writing any file or SQLite record (no duplicates).
 */
export async function generateImageAsset({ prompt, aspectRatio = '1:1' }) {
  if (!isImageApiConfigured()) {
    throw new AppError(
      `Image generation API is not configured. Set IMAGE_API_PROVIDER ("gemini" or "openai") and the corresponding API key (${
        env.imageApiProvider === 'openai' ? 'OPENAI_API_KEY' : 'GEMINI_API_KEY'
      }) in server/.env.`,
      503,
      'IMAGE_API_NOT_CONFIGURED',
      { retryable: false }
    );
  }

  const result =
    env.imageApiProvider === 'openai'
      ? await generateWithOpenAI({ prompt, aspectRatio })
      : await generateWithGemini({ prompt, aspectRatio });

  const ext = result.mimeType.includes('jpeg')
    ? '.jpg'
    : result.mimeType.includes('webp')
    ? '.webp'
    : '.png';
  const filename = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const fullPath = path.join(IMAGES_DIR, filename);
  fs.writeFileSync(fullPath, result.buffer);

  return {
    filename,
    url: `/uploads/images/${filename}`,
    mimeType: result.mimeType,
    size: result.buffer.length,
    provider: result.provider,
  };
}
