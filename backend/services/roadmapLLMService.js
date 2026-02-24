const axios = require('axios');

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Default models per provider
const GROQ_ARCHITECT_MODEL = process.env.GROQ_ARCHITECT_MODEL || "llama-3.3-70b-versatile";
const GROQ_INTEGRATION_MODEL = process.env.GROQ_INTEGRATION_MODEL || "llama-3.3-70b-versatile";
const GROQ_BUILDER_MODEL = process.env.GROQ_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct";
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

    this.lastRefill = Date.now();

    // Store interval ID so the timer can be cleared via dispose().
    this._refillIntervalId = setInterval(() => this.refill(), 1000);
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
      this.queue.push({ tokensNeeded, resolve });
      this.processQueue();
    });
  }

  processQueue() {
    // Reentrancy guard: if a microtask from job.resolve() calls acquire() → processQueue()
    // before this loop finishes, the nested call exits immediately. The active caller
    // continues iterating and will drain any newly enqueued jobs before releasing the lock.
    if (this._processing) return;
    this._processing = true;

    try {
    const now = Date.now();

    this.requestTimestamps = this.requestTimestamps.filter(
      (t) => now - t < 60000
    );

    while (this.queue.length > 0) {
      const job = this.queue[0];

      const rpmExceeded =
        this.requestTimestamps.length >=
        this.requestsPerMinute;

      const tokensInsufficient =
        this.currentTokens < job.tokensNeeded;

      if (rpmExceeded || tokensInsufficient) break;

      this.currentTokens -= job.tokensNeeded;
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
const limiters = {

  [GROQ_ARCHITECT_MODEL]: new ModelRateLimiter({
    tokensPerMinute: parseInt(process.env.GROQ_ARCHITECT_MODEL_TPM, 10) || 12000,
    requestsPerMinute: parseInt(process.env.GROQ_ARCHITECT_MODEL_RPM, 10) || 30
  }),
  [GROQ_INTEGRATION_MODEL]: new ModelRateLimiter({
    tokensPerMinute: parseInt(process.env.GROQ_INTEGRATION_MODEL_TPM, 10) || 12000,
    requestsPerMinute: parseInt(process.env.GROQ_INTEGRATION_MODEL_RPM, 10) || 30
  }),
  [GROQ_BUILDER_MODEL]: new ModelRateLimiter({
    tokensPerMinute: parseInt(process.env.GROQ_BUILDER_MODEL_TPM, 10) || 30000,
    requestsPerMinute: parseInt(process.env.GROQ_BUILDER_MODEL_RPM, 10) || 60
  })
};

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
    console.log(`🤖 [RoadmapLLM] Calling ${model}...`);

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
    if (error.response && error.response.status === 429 && retries > 0) {
      console.log(`⚠️ [RoadmapLLM] Rate limit (429). Retrying in ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
      return callRoadmapLLM(prompt, options, retries - 1, delay * 2);
    }
    console.error(`❌ [RoadmapLLM] Error: ${error.message}`);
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

  const limiter = limiters[model];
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

    const content = response.data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from Groq');
    }

    return content;

  } catch (error) {
    const status = error.response?.status;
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
 * UNIFIED LLM CALLER — Groq Primary, OpenRouter Fallback
 */
async function callLLMWithFallback(prompt, options = {}) {
  const startTime = Date.now();
  const label = options._label || 'LLM';

  try {
    const result = await callRoadmapLLMGroq(prompt, {
      ...options,
      model: options.groqModel || options.model || DEFAULT_GROQ_MODEL
    });
    console.log(`⚡ [${label}] Groq OK in ${Date.now() - startTime}ms`);
    return result;
  } catch (error) {
    console.warn(`⚠️ [${label}] Groq failed, trying OpenRouter...`);
  }

  const result = await callRoadmapLLM(prompt, {
    ...options,
    model: options.openRouterModel || options.model || DEFAULT_OPENROUTER_MODEL
  });
  console.log(`🤖 [${label}] OpenRouter OK in ${Date.now() - startTime}ms`);
  return result;
}

module.exports = {
  callRoadmapLLM,
  callRoadmapLLMGroq,
  callLLMWithFallback,
  parseJSONResponse,
};