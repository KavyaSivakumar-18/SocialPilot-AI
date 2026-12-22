/**
 * Shared retry, timeout, safe-diagnostic logging, and explicit fallback helper
 * for Google Gemini API calls (@google/genai).
 *
 * Rules:
 * - Retries ONLY temporary errors (503, 500, 504, transient 429, timeout/network).
 * - NEVER retries invalid API keys (401), permissions (403), invalid requests (400),
 *   missing models (404), or permanent billing/quota-zero 429 errors.
 * - NEVER logs API keys, headers, or user prompts.
 */

export function classifyGeminiError(err) {
  const rawMsg = String(err?.message || err || '');
  const lower = rawMsg.toLowerCase();
  const status = Number(err?.status || err?.statusCode || 0);

  // Explicit permanent auth / request errors — NEVER retry
  if (status === 401 || lower.includes('api key not valid') || lower.includes('invalid api key')) {
    return { status: 401, retryable: false, kind: 'AUTH_INVALID' };
  }
  if (status === 403 || lower.includes('permission_denied') || lower.includes('permission denied')) {
    return { status: 403, retryable: false, kind: 'PERMISSION_DENIED' };
  }
  if (status === 400 || lower.includes('invalid_argument')) {
    return { status: 400, retryable: false, kind: 'INVALID_REQUEST' };
  }
  if (lower.includes('only supported by the gemini enterprise agent platform') || lower.includes('vertex ai')) {
    return { status: 400, retryable: false, kind: 'VERTEX_ONLY_METHOD' };
  }
  if (status === 404 || lower.includes('not_found') || lower.includes('not found') || lower.includes('no longer available')) {
    return { status: 404, retryable: false, kind: 'MODEL_NOT_FOUND' };
  }

  // Distinguish permanent billing/zero-quota 429 from transient per-minute rate limit 429
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('exceeded your current quota')) {
    const isBillingQuota =
      lower.includes('check your plan and billing') ||
      lower.includes('billing') ||
      lower.includes('limit: 0');
    return {
      status: 429,
      retryable: !isBillingQuota,
      kind: isBillingQuota ? 'QUOTA_BILLING_REQUIRED' : 'RATE_LIMITED',
    };
  }

  // Retryable server/demand/timeout errors
  if (status === 503 || lower.includes('unavailable') || lower.includes('high demand')) {
    return { status: 503, retryable: true, kind: 'HIGH_DEMAND_503' };
  }
  if (status === 500 || status === 502 || status === 504 || lower.includes('internal')) {
    return { status: status || 500, retryable: true, kind: 'SERVER_ERROR' };
  }
  if (err?.name === 'GeminiTimeoutError' || lower.includes('timed out') || lower.includes('deadline_exceeded')) {
    return { status: 504, retryable: true, kind: 'TIMEOUT' };
  }
  if (lower.includes('econnreset') || lower.includes('fetch failed') || lower.includes('network')) {
    return { status: 503, retryable: true, kind: 'NETWORK_ERROR' };
  }

  return { status: status || 502, retryable: false, kind: 'UNKNOWN' };
}

function withTimeout(promise, timeoutMs, model) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Gemini request timed out after ${timeoutMs}ms`);
      err.name = 'GeminiTimeoutError';
      err.status = 504;
      err.model = model;
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function backoffDelayMs(attempt, baseDelayMs = 1000, maxDelayMs = 8000) {
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
  const jitter = Math.floor(Math.random() * 500);
  return exp + jitter;
}

/**
 * Runs `fn(modelName)` with up to `maxAttempts` retries per model using exponential backoff + jitter.
 * If the primary model remains temporarily unavailable (503/500/429/timeout), tries verified
 * `fallbackModels` in order and explicitly reports `fallbackUsed` and `modelUsed`.
 */
export async function executeWithGeminiRetry({
  operation = 'gemini-call',
  primaryModel,
  fallbackModels = [],
  maxAttempts = 3,
  timeoutMs = 30000,
  baseDelayMs = 1000,
  fn,
}) {
  const modelsToTry = Array.from(
    new Set([primaryModel, ...fallbackModels].map((m) => String(m || '').trim()).filter(Boolean))
  );

  let totalAttempts = 0;
  let lastErr = null;
  let lastInfo = null;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx += 1) {
    const model = modelsToTry[mIdx];
    const isFallback = mIdx > 0;

    if (isFallback) {
      console.warn(
        `[Gemini] Explicit fallback activated for "${operation}": primary="${primaryModel}" -> fallback="${model}" after ${lastInfo?.kind || 'temporary failure'}`
      );
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      totalAttempts += 1;
      const startedAt = Date.now();
      try {
        const result = await withTimeout(fn(model), timeoutMs, model);
        const elapsedMs = Date.now() - startedAt;
        console.log(
          `[Gemini] OK op="${operation}" model="${model}" fallback=${isFallback} attempt=${attempt}/${maxAttempts} elapsed=${elapsedMs}ms`
        );
        return {
          result,
          modelUsed: model,
          primaryModel,
          fallbackUsed: isFallback,
          attempts: totalAttempts,
        };
      } catch (err) {
        const elapsedMs = Date.now() - startedAt;
        const info = classifyGeminiError(err);
        lastErr = err;
        lastInfo = info;

        // Safe diagnostic log (no API keys, no prompts, no headers)
        console.warn(
          `[Gemini] FAIL op="${operation}" model="${model}" fallback=${isFallback} attempt=${attempt}/${maxAttempts} status=${info.status} kind=${info.kind} retryable=${info.retryable} elapsed=${elapsedMs}ms`
        );

        // Do NOT retry non-retryable errors (401/403/400/404/billing-429)
        if (!info.retryable) {
          // If primary model is missing (404), stop immediately — never silently mask bad config
          err.geminiInfo = info;
          err.modelAttempted = model;
          throw err;
        }

        if (attempt < maxAttempts) {
          const delay = backoffDelayMs(attempt, baseDelayMs);
          console.log(`[Gemini] Retrying "${model}" in ${delay}ms (attempt ${attempt + 1}/${maxAttempts})...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
  }

  lastErr.geminiInfo = lastInfo;
  lastErr.attempts = totalAttempts;
  throw lastErr;
}
