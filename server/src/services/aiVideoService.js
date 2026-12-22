import fs from 'fs';
import path from 'path';
import env, { isVideoApiConfigured } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { VIDEOS_DIR } from '../middleware/upload.js';

function aspectToRunwayRatio(aspectRatio) {
  switch (aspectRatio) {
    case '16:9':
      return '1280:720';
    case '1:1':
      return '960:960';
    default:
      return '720:1280';
  }
}

async function generateWithRunway({ prompt, aspectRatio, durationSeconds }) {
  const apiKey = env.runwayApiKey || env.videoApiKey;
  const startRes = await fetch(`${env.runwayApiUrl.replace(/\/$/, '')}/text_to_video`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-Runway-Version': '2024-11-06',
    },
    body: JSON.stringify({
      promptText: prompt,
      model: 'gen3a_turbo',
      ratio: aspectToRunwayRatio(aspectRatio),
      duration: Math.min(10, Math.max(5, Number(durationSeconds) || 5)),
    }),
  });

  if (!startRes.ok) {
    const errText = await startRes.text().catch(() => '');
    throw new AppError(
      `Runway Video API failed (${startRes.status}): ${errText.slice(0, 260) || startRes.statusText}`,
      502,
      'VIDEO_API_ERROR'
    );
  }

  const job = await startRes.json();
  const taskId = job.id;
  if (!taskId) {
    throw new AppError('Runway API did not return a task ID.', 502);
  }

  // Poll up to ~60s for quick clips; otherwise return pending status honestly
  for (let i = 0; i < 12; i += 1) {
    await new Promise((r) => setTimeout(r, 5000));
    const pollRes = await fetch(`${env.runwayApiUrl.replace(/\/$/, '')}/tasks/${taskId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'X-Runway-Version': '2024-11-06',
      },
    });
    if (!pollRes.ok) continue;
    const statusData = await pollRes.json();
    if (statusData.status === 'SUCCEEDED' && statusData.output?.[0]) {
      const videoRes = await fetch(statusData.output[0]);
      const buffer = Buffer.from(await videoRes.arrayBuffer());
      const filename = `ai-video-${Date.now()}.mp4`;
      fs.writeFileSync(path.join(VIDEOS_DIR, filename), buffer);
      return {
        completed: true,
        filename,
        url: `/uploads/videos/${filename}`,
        mimeType: 'video/mp4',
        size: buffer.length,
        provider: 'runway',
      };
    }
    if (statusData.status === 'FAILED') {
      throw new AppError(
        `Video generation failed: ${statusData.failure || 'Unknown provider error'}`,
        502
      );
    }
  }

  return {
    completed: false,
    taskId,
    provider: 'runway',
    message: `Video render job ${taskId} is still processing at Runway. Check back in your Runway dashboard or retry once finished.`,
  };
}

async function generateWithVeo({ prompt, aspectRatio, durationSeconds }) {
  const apiKey = env.geminiApiKey || env.videoApiKey;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiVeoModel
  )}:predictLongRunning?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: {
        aspectRatio: ['9:16', '16:9'].includes(aspectRatio) ? aspectRatio : '9:16',
        durationSeconds: Math.min(8, Math.max(5, Number(durationSeconds) || 5)),
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      `Gemini Veo API failed (${res.status}): ${errText.slice(0, 260) || res.statusText}`,
      502,
      'VIDEO_API_ERROR'
    );
  }

  const data = await res.json();
  return {
    completed: false,
    taskId: data.name || '',
    provider: 'veo',
    message: `Veo video generation started (${data.name || 'long-running operation'}). Because video rendering is asynchronous, upload the exported MP4 once ready.`,
  };
}

/**
 * Connects to a real video generation API provider.
 * Throws a clear 503 message when unavailable so users can upload their own videos.
 */
export async function generateVideoAsset({ prompt, aspectRatio = '9:16', durationSeconds = 5 }) {
  if (!isVideoApiConfigured()) {
    throw new AppError(
      'Video generation API is not configured. Set VIDEO_API_PROVIDER ("runway" or "veo") and the corresponding API key (RUNWAY_API_KEY or GEMINI_API_KEY) in server/.env. You can upload your own MP4/MOV/WEBM videos in the Video Studio instead.',
      503,
      'VIDEO_API_NOT_CONFIGURED'
    );
  }

  if (env.videoApiProvider === 'runway') {
    return generateWithRunway({ prompt, aspectRatio, durationSeconds });
  }
  if (env.videoApiProvider === 'veo') {
    return generateWithVeo({ prompt, aspectRatio, durationSeconds });
  }

  throw new AppError(
    `Unsupported VIDEO_API_PROVIDER "${env.videoApiProvider}". Use "runway" or "veo".`,
    400
  );
}
