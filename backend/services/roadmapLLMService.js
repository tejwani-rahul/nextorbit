const axios = require('axios');

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const HUGGINGFACE_API_URL = 'https://router.huggingface.co/v1/chat/completions';

// -------------------------------------------------------
// RATE LIMIT ERROR — thrown when retry-after exceeds threshold
// The cascade engine catches this and skips to the next model
// instead of stalling the entire pipeline.
// -------------------------------------------------------

class RateLimitError extends Error {
  /**
   * @param {object} opts
   * @param {string} opts.provider   – 'groq' | 'openrouter' | 'hf'
   * @param {string} opts.model      – model identifier
   * @param {number} opts.retryAfterMs – how long the provider wants us to wait
   */
  constructor({ provider, model, retryAfterMs }) {
    super(
      `[${provider}] Rate-limited on "${model}" — retry-after ${
        (retryAfterMs / 1000).toFixed(1)
      }s exceeds the cascade wait threshold`
    );
    this.name         = 'RateLimitError';
    this.provider     = provider;
    this.model        = model;
    this.retryAfterMs = retryAfterMs;
    this.isRateLimit  = true;  // fast detection without instanceof
  }
}

// Maximum time (ms) to wait on a 429 before giving up and switching models.
// Below this threshold: wait and retry the same model.
// Above this threshold: throw RateLimitError so the cascade picks the next model.
const RATE_LIMIT_WAIT_THRESHOLD_MS = (() => {
  const parsed = parseInt(process.env.RATE_LIMIT_WAIT_THRESHOLD_MS || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10000; // default 10 s
})();

// Default models per provider
const GROQ_ARCHITECT_MODEL = process.env.GROQ_ARCHITECT_MODEL || "llama-3.3-70b-versatile";
const GROQ_INTEGRATION_MODEL = process.env.GROQ_INTEGRATION_MODEL || "llama-3.3-70b-versatile";
const GROQ_BUILDER_MODEL = process.env.GROQ_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct";
const SKILL_PLANNER_MODEL = process.env.SKILL_PLANNER_MODEL || GROQ_ARCHITECT_MODEL;
const SKILL_BUILDER_MODEL = process.env.SKILL_BUILDER_MODEL || GROQ_BUILDER_MODEL;
const SKILL_EXPANDER_MODEL = process.env.SKILL_EXPANDER_MODEL || SKILL_BUILDER_MODEL;
const SKILL_CHAT_MODEL = process.env.SKILL_CHAT_MODEL || GROQ_ARCHITECT_MODEL;
const DEFAULT_GROQ_MODEL = process.env.DEFAULT_GROQ_MODEL || "moonshotai/kimi-k2-instruct-0905";
const DEFAULT_OPENROUTER_MODEL = process.env.CareerRoadmap_MODEL || "meta-llama/llama-3.3-70b-instruct:free";

// -------------------------------------------------------
// TOKEN BUCKET RATE LIMITER (PER MODEL)
// -------------------------------------------------------
class ModelRateLimiter {
  constructor({ tokensPerMinute, requestsPerMinute }) {
    this.tokensPerMinute = tokensPerMinute;
    this.requestsPerMinute = requestsPerMinute;

    this.tokenCapacity = tokensPerMinute;
    this.currentTokens = tokensPerMinute;

    this.requestTimestamps = [];
    this.queue = [];

    // Reentrancy guard for processQueue.
    // JavaScript is single-threaded, but job.resolve() schedules a microtask that can
    // itself call acquire() → processQueue() before the current loop iteration completes,
    // causing the queue and currentTokens to be read/written in an inconsistent state.
    // The flag ensures only one processQueue invocation runs the dispatch loop at a time;
    // any reentrant call is a no-op — the active caller drains the queue fully before releasing.
    this._processing = false;

    // Cooldown gate set from provider headers (retry-after / reset windows).
    this.blockedUntil = 0;

    this.lastRefill = Date.now();

    // Store interval ID so the timer can be cleared via dispose().
    this._refillIntervalId = setInterval(() => this.refill(), 1000);
    if (typeof this._refillIntervalId?.unref === 'function') {
      this._refillIntervalId.unref();
    }
  }

  /**
   * Stop the refill timer so this limiter instance can be garbage-collected.
   * Call this if you ever tear down or replace a limiter at runtime.
   */
  dispose() {
    if (this._refillIntervalId != null) {
      clearInterval(this._refillIntervalId);
      this._refillIntervalId = null;
    }
  }

  refill() {
    const now = Date.now();
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    this.lastRefill = now;

    const refillAmount = (this.tokensPerMinute / 60) * elapsedSeconds;

    this.currentTokens = Math.min(
      this.tokenCapacity,
      this.currentTokens + refillAmount
    );

    this.processQueue();
  }

  async acquire(tokensNeeded) {
    return new Promise((resolve) => {
      this.queue.push({
        tokensNeeded: Math.max(1, Math.ceil(tokensNeeded)),
        resolve
      });
      this.processQueue();
    });
  }

  setBlockedUntil(timestampMs) {
    if (!Number.isFinite(timestampMs)) return;
    this.blockedUntil = Math.max(this.blockedUntil, timestampMs);
    this.processQueue();
  }

  applyGroqRateLimitHeaders(headers = {}) {
    if (!headers || typeof headers !== 'object') return;

    const now = Date.now();
    const limitTokensHeader = getHeaderValue(headers, 'x-ratelimit-limit-tokens');
    const remainingTokensHeader = getHeaderValue(headers, 'x-ratelimit-remaining-tokens');
    const remainingRequestsHeader = getHeaderValue(headers, 'x-ratelimit-remaining-requests');
    const resetTokensHeader = getHeaderValue(headers, 'x-ratelimit-reset-tokens');
    const resetRequestsHeader = getHeaderValue(headers, 'x-ratelimit-reset-requests');
    const retryAfterHeader = getHeaderValue(headers, 'retry-after');

    const limitTokens = parsePositiveInt(limitTokensHeader, null);
    if (limitTokens != null) {
      this.tokensPerMinute = limitTokens;
      this.tokenCapacity = limitTokens;
      this.currentTokens = Math.min(this.currentTokens, this.tokenCapacity);
    }

    const remainingTokens = parseNonNegativeInt(remainingTokensHeader, null);
    if (remainingTokens != null) {
      this.currentTokens = Math.min(this.tokenCapacity, remainingTokens);
    }

    const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
    if (retryAfterMs > 0) {
      this.setBlockedUntil(now + retryAfterMs);
    }

    const resetTokensMs = parseDurationToMs(resetTokensHeader);
    if (remainingTokens === 0 && resetTokensMs > 0) {
      this.setBlockedUntil(now + resetTokensMs);
    }

    const remainingRequests = parseNonNegativeInt(remainingRequestsHeader, null);
    const resetRequestsMs = parseDurationToMs(resetRequestsHeader);
    if (remainingRequests === 0 && resetRequestsMs > 0) {
      this.setBlockedUntil(now + resetRequestsMs);
    }
  }

  processQueue() {
    // Reentrancy guard: if a microtask from job.resolve() calls acquire() → processQueue()
    // before this loop finishes, the nested call exits immediately. The active caller
    // continues iterating and will drain any newly enqueued jobs before releasing the lock.
    if (this._processing) return;
    this._processing = true;

    try {
      const now = Date.now();

      if (now < this.blockedUntil) {
        return;
      }

      this.requestTimestamps = this.requestTimestamps.filter(
        (t) => now - t < 60000
      );

      while (this.queue.length > 0) {
        const job = this.queue[0];

        const rpmExceeded =
          this.requestTimestamps.length >=
          this.requestsPerMinute;

        const effectiveTokensNeeded = Math.min(job.tokensNeeded, this.tokenCapacity);
        const tokensInsufficient = this.currentTokens < effectiveTokensNeeded;

        if (rpmExceeded || tokensInsufficient) break;

        this.currentTokens -= effectiveTokensNeeded;
        this.requestTimestamps.push(now);

        this.queue.shift();
        job.resolve();
      }
    } finally {
      this._processing = false;
    }
  }
}

// -------------------------------------------------------
// LIMITERS PER MODEL (Groq Free Tier Safe Defaults)
// -------------------------------------------------------
function parsePositiveInt(rawValue, fallback) {
  const parsed = parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegativeInt(rawValue, fallback) {
  const parsed = parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function getHeaderValue(headers, headerName) {
  if (!headers || typeof headers !== 'object') return undefined;

  if (headers[headerName] != null) {
    return headers[headerName];
  }

  const wanted = String(headerName).toLowerCase();
  for (const key of Object.keys(headers)) {
    if (String(key).toLowerCase() === wanted) {
      return headers[key];
    }
  }

  return undefined;
}

function parseDurationToMs(rawValue) {
  if (rawValue == null) return 0;
  const input = String(rawValue).trim();
  if (!input) return 0;

  if (/^\d+(?:\.\d+)?$/.test(input)) {
    return Math.ceil(parseFloat(input) * 1000);
  }

  const durationPattern = /(\d+(?:\.\d+)?)(ms|s|m|h|d)/gi;
  let totalMs = 0;
  let matched = false;
  let match;

  while ((match = durationPattern.exec(input)) !== null) {
    matched = true;
    const value = parseFloat(match[1]);
    const unit = String(match[2]).toLowerCase();

    if (!Number.isFinite(value)) continue;

    if (unit === 'ms') totalMs += value;
    if (unit === 's') totalMs += value * 1000;
    if (unit === 'm') totalMs += value * 60000;
    if (unit === 'h') totalMs += value * 3600000;
    if (unit === 'd') totalMs += value * 86400000;
  }

  return matched ? Math.ceil(totalMs) : 0;
}

function parseRetryAfterMs(rawValue) {
  if (rawValue == null) return 0;
  const input = String(rawValue).trim();
  if (!input) return 0;

  if (/^\d+(?:\.\d+)?$/.test(input)) {
    return Math.ceil(parseFloat(input) * 1000);
  }

  const targetTime = Date.parse(input);
  if (!Number.isFinite(targetTime)) return 0;

  return Math.max(0, targetTime - Date.now());
}

function getGroqRetryDelayMs(headers, fallbackMs) {
  const retryAfterMs = parseRetryAfterMs(getHeaderValue(headers, 'retry-after'));
  if (retryAfterMs > 0) return retryAfterMs;

  const resetTokensMs = parseDurationToMs(getHeaderValue(headers, 'x-ratelimit-reset-tokens'));
  const resetRequestsMs = parseDurationToMs(getHeaderValue(headers, 'x-ratelimit-reset-requests'));
  const resetWindowMs = Math.max(resetTokensMs, resetRequestsMs);

  if (resetWindowMs > 0) return resetWindowMs;
  return fallbackMs;
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function createModelLimiter({ tpmEnvName, rpmEnvName, defaultTpm, defaultRpm }) {
  return new ModelRateLimiter({
    tokensPerMinute: parsePositiveInt(process.env[tpmEnvName], defaultTpm),
    requestsPerMinute: parsePositiveInt(process.env[rpmEnvName], defaultRpm)
  });
}

const limiters = {};
const dynamicLimiters = {};

function registerLimiter(model, config) {
  if (!model || limiters[model]) return;
  limiters[model] = createModelLimiter(config);
}

registerLimiter(GROQ_ARCHITECT_MODEL, {
  tpmEnvName: 'GROQ_ARCHITECT_MODEL_TPM',
  rpmEnvName: 'GROQ_ARCHITECT_MODEL_RPM',
  defaultTpm: 12000,
  defaultRpm: 30
});

// GROQ_INTEGRATION_MODEL is now scout-17b (lighter, separate TPM budget from architect)
registerLimiter(GROQ_INTEGRATION_MODEL, {
  tpmEnvName: 'GROQ_INTEGRATION_MODEL_TPM',
  rpmEnvName: 'GROQ_INTEGRATION_MODEL_RPM',
  defaultTpm: 30000,  // meta-llama/llama-4-scout-17b: 30,000 TPM (verified from Groq console limits page)
  defaultRpm: 30
});

registerLimiter(GROQ_BUILDER_MODEL, {
  tpmEnvName: 'GROQ_BUILDER_MODEL_TPM',
  rpmEnvName: 'GROQ_BUILDER_MODEL_RPM',
  defaultTpm: 30000,  // meta-llama/llama-4-scout-17b: 30,000 TPM (verified from Groq console limits page)
  defaultRpm: 30
});

registerLimiter(SKILL_PLANNER_MODEL, {
  tpmEnvName: 'SKILL_PLANNER_MODEL_TPM',
  rpmEnvName: 'SKILL_PLANNER_MODEL_RPM',
  defaultTpm: 12000,
  defaultRpm: 30
});

registerLimiter(SKILL_BUILDER_MODEL, {
  tpmEnvName: 'SKILL_BUILDER_MODEL_TPM',
  rpmEnvName: 'SKILL_BUILDER_MODEL_RPM',
  defaultTpm: 30000,  // meta-llama/llama-4-scout-17b: 30,000 TPM (verified from Groq console limits page)
  defaultRpm: 30
});

registerLimiter(SKILL_EXPANDER_MODEL, {
  tpmEnvName: 'SKILL_EXPANDER_MODEL_TPM',
  rpmEnvName: 'SKILL_EXPANDER_MODEL_RPM',
  defaultTpm: 30000,  // meta-llama/llama-4-scout-17b: 30,000 TPM (verified from Groq console limits page)
  defaultRpm: 30
});

registerLimiter(SKILL_CHAT_MODEL, {
  tpmEnvName: 'SKILL_CHAT_MODEL_TPM',
  rpmEnvName: 'SKILL_CHAT_MODEL_RPM',
  defaultTpm: 6000,   // llama-3.1-8b-instant: 6,000 TPM (free tier) — https://console.groq.com/docs/rate-limits
  defaultRpm: 30      // if SKILL_CHAT_MODEL is overridden to 70b, set SKILL_CHAT_MODEL_TPM=12000 in .env
});



// Conservative fallback for any Groq model NOT explicitly registered above.
// Uses 6,000 TPM (the lower free-tier limit) to avoid unintentional rate limit violations.
// Override for your specific model with GROQ_UNREGISTERED_MODEL_TPM in .env if needed.
const FALLBACK_GROQ_MODEL_TPM = parsePositiveInt(
  process.env.GROQ_UNREGISTERED_MODEL_TPM,
  parsePositiveInt(
    process.env.GROQ_DEFAULT_MODEL_TPM,
    parsePositiveInt(process.env.DEFAULT_GROQ_MODEL_TPM, 6000)  // conservative: free tier lower bound
  )
);

const FALLBACK_GROQ_MODEL_RPM = parsePositiveInt(
  process.env.GROQ_UNREGISTERED_MODEL_RPM,
  parsePositiveInt(
    process.env.GROQ_DEFAULT_MODEL_RPM,
    parsePositiveInt(process.env.DEFAULT_GROQ_MODEL_RPM, 30)
  )
);

function getLimiterForModel(model) {
  if (!model) return null;
  if (limiters[model]) return limiters[model];

  if (!dynamicLimiters[model]) {
    console.warn(
      `⚠️ [RoadmapLLM] Missing limiter config for Groq model "${model}". Using fallback ${FALLBACK_GROQ_MODEL_TPM} TPM / ${FALLBACK_GROQ_MODEL_RPM} RPM.`
    );

    dynamicLimiters[model] = new ModelRateLimiter({
      tokensPerMinute: FALLBACK_GROQ_MODEL_TPM,
      requestsPerMinute: FALLBACK_GROQ_MODEL_RPM
    });
  }

  return dynamicLimiters[model];
}

/**
 * Call OpenRouter API (Fallback provider — wider model selection, slower)
 */
async function callRoadmapLLM(prompt, options = {}, retries = 3, delay = 5000) {
  const {
    systemPrompt = 'You are a career roadmap architect. Output strict JSON only.',
    model = DEFAULT_OPENROUTER_MODEL,
    temperature = 0.2,
    maxTokens = 4000
  } = options;

  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY not configured');
  }

  try {
    console.log(`🤖 [RoadmapLLM] Calling OpenRouter (${model})...`);

    const headers = {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json'
    };

    const payload = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" }
    };

    const response = await axios.post(
      OPENROUTER_API_URL,
      payload,
      { headers, timeout: 120000 }
    );

    const content = response.data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenRouter');
    }

    return content;

  } catch (error) {
    const status = error.response?.status;
    const responseHeaders = error.response?.headers || {};

    if (status === 429) {
      const retryDelayMs = parseRetryAfterMs(
        getHeaderValue(responseHeaders, 'retry-after')
      ) || delay;

      if (retryDelayMs > RATE_LIMIT_WAIT_THRESHOLD_MS) {
        console.warn(
          `⏱️  [RoadmapLLM] OpenRouter 429 for "${model}" — retry-after ${
            (retryDelayMs / 1000).toFixed(1)
          }s exceeds threshold. Escalating to cascade.`
        );
        throw new RateLimitError({ provider: 'openrouter', model, retryAfterMs: retryDelayMs });
      }

      if (retries > 0) {
        console.log(`⚠️  [RoadmapLLM] OpenRouter 429. Waiting ${retryDelayMs}ms then retrying...`);
        await new Promise(r => setTimeout(r, retryDelayMs));
        return callRoadmapLLM(prompt, options, retries - 1, retryDelayMs * 2);
      }
    }

    console.error(`❌ [RoadmapLLM] OpenRouter Error: ${error.message}`);
    throw error;
  }
}

/**
 * Call Groq API (Ultra-fast inference, ideal for real-time generation)
 */
async function callRoadmapLLMGroq(prompt, options = {}, retries = 2, delay = 5000) {
  const {
    systemPrompt = 'You are a career roadmap architect. Output strict JSON only.',
    model = DEFAULT_GROQ_MODEL,
    temperature = 0.2,
    maxTokens = 6000
  } = options;

  if (!process.env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY not configured');
  }

  const limiter = getLimiterForModel(model);
  const estimatedTokens = maxTokens + 1500;

  if (limiter) {
    await limiter.acquire(estimatedTokens);
  }

  try {
    console.log(`⚡ [RoadmapLLM] Calling Groq (${model})...`);

    const headers = {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json'
    };

    const payload = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" }
    };

    const response = await axios.post(
      GROQ_API_URL,
      payload,
      { headers, timeout: 60000 }
    );

    if (limiter) {
      limiter.applyGroqRateLimitHeaders(response.headers);
    }

    const content = response.data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from Groq');
    }

    return content;

  } catch (error) {
    const responseHeaders = error.response?.headers || {};
    if (limiter) {
      limiter.applyGroqRateLimitHeaders(responseHeaders);
    }

    const status = error.response?.status;

    if (status === 429) {
      const retryDelayMs = getGroqRetryDelayMs(responseHeaders, delay);

      if (retryDelayMs > RATE_LIMIT_WAIT_THRESHOLD_MS) {
        // Too long to wait — signal the cascade to switch models immediately.
        console.warn(
          `⏱️  [RoadmapLLM] Groq 429 for "${model}" — retry-after ${
            (retryDelayMs / 1000).toFixed(1)
          }s exceeds threshold (${
            (RATE_LIMIT_WAIT_THRESHOLD_MS / 1000).toFixed(1)
          }s). Escalating to cascade.`
        );
        throw new RateLimitError({ provider: 'groq', model, retryAfterMs: retryDelayMs });
      }

      if (retries > 0) {
        console.warn(`⚠️  [RoadmapLLM] Groq 429 for "${model}". Waiting ${retryDelayMs}ms then retrying...`);
        await sleep(retryDelayMs);
        return callRoadmapLLMGroq(prompt, options, retries - 1, Math.min(retryDelayMs * 2, 60000));
      }
    }

    if (status === 400) {
      console.error(`❌ [RoadmapLLM] Groq Bad Request:`, error.response.data?.error?.message || error.message);
    }
    console.error(`❌ [RoadmapLLM] Groq Error: ${error.message}`);
    throw error;
  }
}

// -------------------------------------------------------
// JSON PARSER (CLEAN LLM OUTPUT)
// -------------------------------------------------------
function parseJSONResponse(content) {
  try {
    if (!content) throw new Error('Empty content');

    let cleaned = content;

    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/g, '');

    const markdownMatch =
      cleaned.match(/```json\s*([\s\S]*?)\s*```/) ||
      cleaned.match(/```\s*([\s\S]*?)\s*```/);

    if (markdownMatch) cleaned = markdownMatch[1];

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');

    if (firstBrace !== -1 && lastBrace !== -1) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    cleaned = cleaned.replace(/,\s*([\]\}])/g, '$1');

    return JSON.parse(cleaned);

  } catch (error) {
    console.error('JSON Parse Failed');
    throw new Error('Invalid JSON from LLM');
  }
}

/**
 * Call Hugging Face API
 */
async function callRoadmapLLMHuggingFace(prompt, options = {}, retries = 2, delay = 5000) {
  const {
    systemPrompt = 'You are a career roadmap architect. Output strict JSON only.',
    model = 'moonshotai/Kimi-K2-Instruct-0905:novita',
    temperature = 0.2,
    maxTokens = 10000
  } = options;

  if (!process.env.HF_TOKEN) {
    throw new Error('HF_TOKEN not configured');
  }

  try {
    console.log(`🤗 [RoadmapLLM] Calling Hugging Face (${model})...`);

    const headers = {
      Authorization: `Bearer ${process.env.HF_TOKEN}`,
      'Content-Type': 'application/json'
    };

    const payload = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" }
    };

    const response = await axios.post(
      HUGGINGFACE_API_URL,
      payload,
      { headers, timeout: 120000 }
    );

    const content = response.data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from Hugging Face');
    }

    return content;

  } catch (error) {
    const status = error.response?.status;
    const responseHeaders = error.response?.headers || {};

    if (status === 429) {
      const retryDelayMs = parseRetryAfterMs(
        getHeaderValue(responseHeaders, 'retry-after')
      ) || delay;

      if (retryDelayMs > RATE_LIMIT_WAIT_THRESHOLD_MS) {
        console.warn(
          `⏱️  [RoadmapLLM] HuggingFace 429 for "${model}" — retry-after ${
            (retryDelayMs / 1000).toFixed(1)
          }s exceeds threshold. Escalating to cascade.`
        );
        throw new RateLimitError({ provider: 'hf', model, retryAfterMs: retryDelayMs });
      }

      if (retries > 0) {
        console.log(`⚠️  [RoadmapLLM] HuggingFace 429. Waiting ${retryDelayMs}ms then retrying...`);
        await new Promise(r => setTimeout(r, retryDelayMs));
        return callRoadmapLLMHuggingFace(prompt, options, retries - 1, retryDelayMs * 2);
      }
    }

    console.error(`❌ [RoadmapLLM] Hugging Face Error:`, error.response?.data?.error || error.message);
    throw error;
  }
}

/**
 * UNIFIED LLM CALLER — Backward-compatibility shim.
 *
 * Legacy callers that previously used this function are gradually being
 * migrated to callWithCascade() directly.  Until migration is complete
 * this wrapper uses the CONTENT_GEN tier cascade, which replicates the
 * old Groq-primary / OpenRouter-fallback behaviour through the env config.
 *
 * @deprecated  Prefer callWithCascade(tier, prompt, options) for new code.
 */
async function callLLMWithFallback(prompt, options = {}) {
  return getCascade()('CONTENT_GEN', prompt, options);
}

// Lazy-cached reference to break circular dependency (modelCascade → roadmapLLMService).
// Resolved once on first call, then reused directly for all subsequent calls.
let _cascadeRef = null;
function getCascade() {
  if (!_cascadeRef) _cascadeRef = require('./modelCascade').callWithCascade;
  return _cascadeRef;
}

module.exports = {
  callRoadmapLLM,
  callRoadmapLLMGroq,
  callRoadmapLLMHuggingFace,
  callLLMWithFallback,
  parseJSONResponse,
  RateLimitError,
  // Re-exported for convenience so callers only need one import.
  // Delegates to getCascade() to safely break the circular require.
  callWithCascade: (...args) => getCascade()(...args),
};