/**
 * Model Cascade Engine  v2
 *
 * Provides a single entry point for ALL LLM calls in NextOrbit.
 *
 * ─── KEY DESIGN PRINCIPLES ────────────────────────────────────────────────────
 *
 *  1. PHASE-SPECIFIC TIERS
 *     The roadmap pipeline has three phases (Architect / Builder / Integration).
 *     Each phase gets its own model chain, sized to its compute requirements:
 *       CAREER_ROADMAP_ARCHITECT   → heavy (70b+)
 *       CAREER_ROADMAP_BUILDER     → heavy-to-medium (scout 17b or 70b)
 *       CAREER_ROADMAP_INTEGRATION → medium (lighter, cheaper)
 *
 *  2. SMART RATE-LIMIT HANDLING
 *     The underlying provider callers (callRoadmapLLMGroq etc.) already throw a
 *     RateLimitError when `retry-after` exceeds RATE_LIMIT_WAIT_THRESHOLD_MS.
 *     The cascade catches that signal and routes to the next model IMMEDIATELY.
 *     For shorter waits the provider caller retries internally — we don't double-wait.
 *
 *  3. ERROR CLASSIFICATION
 *     Each failure is classified before we decide what to do:
 *       RATE_LIMITED  → provider is overloaded: if wait > threshold, cascade; else wait+retry
 *       PERMANENT     → bad model name, wrong key, 400/404: cascade immediately
 *       SERVER_ERROR  → 5xx transient: brief pause then cascade
 *       TIMEOUT       → network timeout: cascade immediately
 *       NETWORK       → connection refused/reset: cascade immediately
 *
 *  4. ENV CONFIG FORMAT
 *     Every tier can be overridden via a MODELS_<TIER> environment variable:
 *
 *       MODELS_<TIER>=provider:model,provider:model,...
 *
 *     Providers: groq | openrouter | hf
 *     First entry = primary. Rest are tried in order on failure.
 *
 *     Examples:
 *       MODELS_CAREER_CONFIG=hf:moonshotai/Kimi-K2-Instruct-0905:novita,groq:llama-3.3-70b-versatile
 *       MODELS_CAREER_ROADMAP_ARCHITECT=groq:llama-3.3-70b-versatile,groq:meta-llama/llama-4-scout-17b-16e-instruct
 *       MODELS_TREND_SIGNAL=groq:llama-3.1-8b-instant,groq:llama-3.3-70b-versatile
 *
 *  5. WAIT THRESHOLD
 *     Controlled by RATE_LIMIT_WAIT_THRESHOLD_MS env var (default 10 000 ms).
 *     This value is shared with roadmapLLMService.js which reads the same var.
 *
 * ─── TIER TABLE ───────────────────────────────────────────────────────────────
 *
 *  Tier name                    Task                              Weight
 *  ────────────────────────────────────────────────────────────────────────────
 *  CAREER_CONFIG                Career config Pass 1 & 2          🔴 Heavy
 *  CAREER_ROADMAP_ARCHITECT     Roadmap curriculum skeleton        🔴 Heavy
 *  CAREER_ROADMAP_BUILDER       Per-tool deep content              🔴 Heavy-Med
 *  CAREER_ROADMAP_INTEGRATION   Cross-tool gap analysis            🟡 Medium
 *  SKILL_ROADMAP                Skill roadmap planner              🔴 Heavy
 *  SKILL_EXPANDER               Per-level unit expansion           🟡 Medium
 *  CONTENT_GEN                  Unit content enrichment            🟡 Medium
 *  TREND_SIGNAL                 TrendScout JSON extraction         🟢 Light
 *  CHAT                         Skill chat responses               🟢 Light
 *
 * ─── USAGE ────────────────────────────────────────────────────────────────────
 *
 *   const { callWithCascade } = require('./modelCascade');
 *
 *   // Phase-aware roadmap call:
 *   const response = await callWithCascade('CAREER_ROADMAP_ARCHITECT', prompt, {
 *     systemPrompt: '...',
 *     temperature: 0.15,
 *     maxTokens: 4000,
 *     _label: 'Architect'
 *   });
 */

'use strict';

const {
  callRoadmapLLMGroq,
  callRoadmapLLM,             // OpenRouter
  callRoadmapLLMHuggingFace,
} = require('./roadmapLLMService');

// ─── PROVIDER REGISTRY ────────────────────────────────────────────────────────

const PROVIDER_CALLERS = {
  groq:        callRoadmapLLMGroq,
  openrouter:  callRoadmapLLM,
  hf:          callRoadmapLLMHuggingFace,
};

// ─── ERROR CLASSIFICATION ────────────────────────────────────────────────────
//
//  The underlying callers throw RateLimitError (custom) when retry-after
//  exceeds the threshold, and plain Axios errors for everything else.
//  We classify each error so the cascade can decide what to do.

const ERROR_CLASS = {
  RATE_LIMITED:  'RATE_LIMITED',   // 429 / RateLimitError — check wait time
  PERMANENT:     'PERMANENT',      // 400 / 401 / 403 / 404 / 422 — cascade now
  SERVER_ERROR:  'SERVER_ERROR',   // 500-599 — brief pause, then cascade
  TIMEOUT:       'TIMEOUT',        // ETIMEDOUT / ECONNABORTED — cascade now
  NETWORK:       'NETWORK',        // ECONNRESET / ENOTFOUND — cascade now
  UNKNOWN:       'UNKNOWN',        // anything else — cascade now
};

function classifyError(err) {
  // RateLimitError thrown by provider callers when retry-after > threshold
  if (err?.isRateLimit === true ||
      err?.name === 'RateLimitError' ||
      err?.response?.status === 429) {
    return ERROR_CLASS.RATE_LIMITED;
  }

  const status = err?.response?.status;
  if (status) {
    if ([400, 401, 403, 404, 422].includes(status)) return ERROR_CLASS.PERMANENT;
    if (status >= 500 && status <= 599)              return ERROR_CLASS.SERVER_ERROR;
  }

  const code = err?.code;
  if (code === 'ETIMEDOUT' || code === 'ECONNABORTED') return ERROR_CLASS.TIMEOUT;
  if (code === 'ECONNRESET' || code === 'ENOTFOUND' ||
      code === 'ECONNREFUSED' || code === 'EAI_AGAIN') return ERROR_CLASS.NETWORK;

  return ERROR_CLASS.UNKNOWN;
}

// ─── RATE-LIMIT WAIT THRESHOLD ────────────────────────────────────────────────
// Shared with roadmapLLMService.js (both read the same env var).
// If retry-after > threshold → cascade. If ≤ threshold → underlying caller waits.

const RATE_LIMIT_WAIT_THRESHOLD_MS = (() => {
  const parsed = parseInt(process.env.RATE_LIMIT_WAIT_THRESHOLD_MS || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10_000;
})();

// ─── DEFAULT CASCADE CHAINS ───────────────────────────────────────────────────
//
//  Ordering philosophy:
//    • Heavy tiers:  put the best-capable model first (quality matters)
//    • Light tiers:  put the fastest/cheapest model first (speed matters)
//    • Always end with OpenRouter as the last-resort fallback

const DEFAULT_CHAINS = {

  // ── CAREER CONFIG ─────────────────────────────────────────────────────────
  // Needs highest JSON quality: HF Kimi-K2 first (large context + strong JSON),
  // then Groq 70b, then OpenRouter as safety net.
  CAREER_CONFIG: [
    { provider: 'hf',         model: process.env.CAREER_CONFIG_HF_MODEL   || 'moonshotai/Kimi-K2-Instruct-0905:novita' },
    { provider: 'groq',       model: process.env.CAREER_CONFIG_GROQ_MODEL  || 'llama-3.3-70b-versatile' },
    { provider: 'openrouter', model: process.env.CAREER_CONFIG_OR_MODEL    || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // ── CAREER ROADMAP — PHASE-SPECIFIC ───────────────────────────────────────

  // ARCHITECT: designs the full curriculum skeleton → needs best reasoning.
  // Primary: 70b (deep planning). Fallback 1: scout-17b (fast, still capable).
  // Fallback 2: OpenRouter 70b (slower but reliable).
  CAREER_ROADMAP_ARCHITECT: [
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
    { provider: 'groq',       model: process.env.GROQ_BUILDER_MODEL        || 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'openrouter', model: process.env.CareerRoadmap_MODEL       || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // BUILDER: generates per-tool deep content in volume → speed + quality balance.
  // Primary: scout-17b (fast, high TPM limit = can run tools in quick succession).
  // Fallback 1: 70b versatile (slower but higher reasoning).
  // Fallback 2: OpenRouter.
  CAREER_ROADMAP_BUILDER: [
    { provider: 'groq',       model: process.env.GROQ_BUILDER_MODEL        || 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
    { provider: 'openrouter', model: process.env.CareerRoadmap_MODEL       || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // INTEGRATION: cross-tool gap analysis → lighter task, smaller prompt/output.
  // Primary: scout-17b (fast enough, keeps TPM separate from builder budget).
  // Fallback 1: 70b (if scout is rate-limited).
  // Fallback 2: OpenRouter.
  CAREER_ROADMAP_INTEGRATION: [
    { provider: 'groq',       model: process.env.GROQ_INTEGRATION_MODEL    || 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
    { provider: 'openrouter', model: process.env.CareerRoadmap_MODEL       || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // ── SKILL ROADMAP ─────────────────────────────────────────────────────────
  // Planner layer: high-level blueprint — quality over speed.
  SKILL_ROADMAP: [
    { provider: 'groq',       model: process.env.SKILL_PLANNER_MODEL       || 'llama-3.3-70b-versatile' },
    { provider: 'groq',       model: process.env.SKILL_BUILDER_MODEL       || 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'openrouter', model: process.env.CareerRoadmap_MODEL       || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // Expander layer: per-level unit expansion — compact output, speed matters.
  SKILL_EXPANDER: [
    { provider: 'groq',       model: process.env.SKILL_EXPANDER_MODEL      || 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'groq',       model: process.env.SKILL_PLANNER_MODEL       || 'llama-3.3-70b-versatile' },
    { provider: 'openrouter', model: process.env.CareerRoadmap_MODEL       || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // ── CONTENT & UTILITIES ───────────────────────────────────────────────────

  // Unit content enrichment: medium-heavy (rich JSON output per unit)
  CONTENT_GEN: [
    { provider: 'groq',       model: process.env.GROQ_BUILDER_MODEL        || 'meta-llama/llama-4-scout-17b-16e-instruct' },
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
    { provider: 'openrouter', model: process.env.CareerRoadmap_MODEL       || 'meta-llama/llama-3.3-70b-instruct:free' },
  ],

  // TrendScout signal extraction: small JSON task → fastest/cheapest model first
  TREND_SIGNAL: [
    { provider: 'groq',       model: process.env.TREND_SCOUT_SIGNAL_MODEL  || 'llama-3.1-8b-instant' },
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
  ],

  // Skill chat: conversational, latency-sensitive → light model first
  CHAT: [
    { provider: 'groq',       model: process.env.SKILL_CHAT_MODEL          || 'llama-3.1-8b-instant' },
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
  ],

  // Input validation: quick Boolean classification → lightweight/fast model
  INPUT_VALIDATION: [
    { provider: 'groq',       model: process.env.INPUT_VALIDATION_MODEL    || 'llama-3.1-8b-instant' },
    { provider: 'groq',       model: process.env.GROQ_ARCHITECT_MODEL      || 'llama-3.3-70b-versatile' },
  ],
};

// ─── ENV VAR PARSER ───────────────────────────────────────────────────────────
// Parses "provider:model/name,provider:model/name" → [{provider, model}, ...]
// Handles model names that contain colons (e.g., "hf:Kimi:novita").

function parseModelList(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const entries = [];

  for (const token of raw.split(',')) {
    const trimmed = token.trim();
    if (!trimmed) continue;

    // Split only on the FIRST colon — remainder is the full model name.
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) {
      console.warn(`[ModelCascade] Invalid entry (no provider prefix): "${trimmed}" — skipping`);
      continue;
    }

    const provider = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const model    = trimmed.slice(colonIdx + 1).trim();

    if (!PROVIDER_CALLERS[provider]) {
      console.warn(
        `[ModelCascade] Unknown provider "${provider}" — supported: ${Object.keys(PROVIDER_CALLERS).join(', ')}`
      );
      continue;
    }
    if (!model) {
      console.warn(`[ModelCascade] Empty model name in "${trimmed}" — skipping`);
      continue;
    }

    entries.push({ provider, model });
  }

  return entries;
}

// ─── CHAIN CACHE ─────────────────────────────────────────────────────────────
// Chains are built once on first use and cached for the process lifetime.

const _resolvedChains = {};

function getChain(tier) {
  const upperTier = String(tier).toUpperCase();
  if (_resolvedChains[upperTier]) return _resolvedChains[upperTier];

  const envKey  = `MODELS_${upperTier}`;
  const fromEnv = process.env[envKey] ? parseModelList(process.env[envKey]) : [];
  const chain   = fromEnv.length > 0 ? fromEnv : (DEFAULT_CHAINS[upperTier] || []);

  if (chain.length === 0) {
    console.warn(`[ModelCascade] ⚠️  No models configured for tier "${upperTier}". Set ${envKey} in .env`);
  }

  _resolvedChains[upperTier] = chain;
  return chain;
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
}

function shortMsg(err) {
  return (err?.response?.data?.error?.message || err?.message || 'unknown error').slice(0, 100);
}

// ─── CORE CASCADE FUNCTION ────────────────────────────────────────────────────

/**
 * Call an LLM using the named tier's cascade chain.
 *
 * Decision tree for each failure:
 *
 *  ┌─ RateLimitError (retry-after > threshold, thrown by provider caller)
 *  │    └─ cascade to NEXT model immediately (provider already decided it's too long)
 *  │
 *  ├─ 429 (short wait — provider caller handles it internally and retries)
 *  │    └─ only bubbles up here if ALL internal retries exhausted → cascade
 *  │
 *  ├─ PERMANENT (400/401/403/404/422)
 *  │    └─ cascade immediately — this model can never serve this request
 *  │
 *  ├─ SERVER_ERROR (5xx)
 *  │    └─ wait 2 s then cascade
 *  │
 *  └─ TIMEOUT / NETWORK / UNKNOWN
 *       └─ cascade immediately
 *
 * @param {string} tier      - Tier name (case-insensitive), e.g. 'CAREER_ROADMAP_ARCHITECT'
 * @param {string} prompt    - User/task prompt
 * @param {object} options   - Forwarded to provider callers
 *   @param {string}  [options.systemPrompt]
 *   @param {number}  [options.temperature]
 *   @param {number}  [options.maxTokens]
 *   @param {string}  [options._label]  - Used in log lines
 * @returns {Promise<string>} Raw LLM response string
 * @throws  {Error} Aggregated error if all models fail
 */
async function callWithCascade(tier, prompt, options = {}) {
  const chain    = getChain(tier);
  const label    = options._label || tier;
  const startMs  = Date.now();

  if (chain.length === 0) {
    throw new Error(`[ModelCascade] Tier "${tier}" has no models configured.`);
  }

  const failures = [];
  let idx = 0;

  while (idx < chain.length) {
    const { provider, model } = chain[idx];
    const caller = PROVIDER_CALLERS[provider];
    const isLast = idx === chain.length - 1;
    const entry  = `${provider}:${model}`;

    console.log(`[ModelCascade] [${label}] ▶ #${idx + 1}/${chain.length}: ${entry}`);

    try {
      const result = await caller(prompt, { ...options, model });
      const elapsed = Date.now() - startMs;
      console.log(`[ModelCascade] ✅ [${label}] OK — ${entry} in ${elapsed}ms`);
      return result;

    } catch (err) {
      const errClass = classifyError(err);
      const status   = err?.response?.status;
      const msg      = shortMsg(err);
      failures.push({ provider, model, errClass, status, msg });

      // ── RATE LIMITED ────────────────────────────────────────────────────────
      if (errClass === ERROR_CLASS.RATE_LIMITED) {
        // The provider caller throws RateLimitError only when retry-after > threshold.
        // That means it already decided a wait is too long — cascade now.
        const retryAfterMs = err?.retryAfterMs || 0;
        console.warn(
          `[ModelCascade] ⚠️  [${label}] ${entry} rate-limited` +
          (retryAfterMs ? ` (retry-after ${(retryAfterMs / 1000).toFixed(1)}s > threshold)` : '') +
          (isLast ? ' — no more models.' : ' — cascading to next model.')
        );
        idx++;
        continue;
      }

      // ── SERVER ERROR (5xx) ──────────────────────────────────────────────────
      if (errClass === ERROR_CLASS.SERVER_ERROR) {
        if (!isLast) {
          console.warn(
            `[ModelCascade] ⚠️  [${label}] ${entry} server error ${status} — waiting 2s then trying next model...`
          );
          await sleep(2000);
        }
        idx++;
        continue;
      }

      // ── PERMANENT / TIMEOUT / NETWORK / UNKNOWN ─────────────────────────────
      const reasonStr = status ? `HTTP ${status}` : `${errClass}`;
      if (!isLast) {
        console.warn(
          `[ModelCascade] ⚠️  [${label}] ${entry} failed (${reasonStr}: ${msg}) — switching model.`
        );
      }
      idx++;
    }
  }

  // All entries exhausted — build a readable aggregate error
  const elapsed = Date.now() - startMs;
  const summary = failures
    .map((f, i) =>
      `  #${i + 1} ${f.provider}:${f.model} [${f.errClass}${f.status ? ` ${f.status}` : ''}] — ${f.msg}`
    )
    .join('\n');

  const agg = new Error(
    `[ModelCascade] All ${chain.length} model(s) failed for tier "${tier}" ` +
    `(label: ${label}, ${elapsed}ms total).\n${summary}`
  );
  agg.cascadeFailures = failures;
  agg.tier  = tier;
  throw agg;
}

// ─── PUBLIC HELPERS ───────────────────────────────────────────────────────────

/**
 * Returns the resolved model chain for a tier as strings (for health checks).
 */
function getModelsForTier(tier) {
  return getChain(tier).map(e => `${e.provider}:${e.model}`);
}

/**
 * Print all configured chains to console.
 * Call once at server startup for full observability.
 */
function logAllChains() {
  const allTiers = Object.keys(DEFAULT_CHAINS);
  console.log('\n[ModelCascade] ══════════════════════════════════════════════');
  console.log('[ModelCascade]  Configured Model Cascade Chains');
  console.log('[ModelCascade] ══════════════════════════════════════════════');

  // Group by prefix for readability
  const groups = {};
  for (const tier of allTiers) {
    const prefix = tier.includes('_') ? tier.split('_')[0] : tier;
    if (!groups[prefix]) groups[prefix] = [];
    groups[prefix].push(tier);
  }

  for (const [group, tiers] of Object.entries(groups)) {
    console.log(`[ModelCascade]  ${group}`);
    for (const tier of tiers) {
      const chain  = getChain(tier);
      const envSet = !!process.env[`MODELS_${tier}`];
      const src    = envSet ? '(env)' : '(default)';
      if (chain.length === 0) {
        console.log(`[ModelCascade]    ${tier.padEnd(34)}: ⚠️  NO MODELS`);
      } else {
        const preview = chain
          .map((e, i) => `${i === 0 ? '⚡' : '→'} ${e.provider}:${e.model}`)
          .join('  ');
        console.log(`[ModelCascade]    ${tier.padEnd(34)}: ${preview}  ${src}`);
      }
    }
  }

  console.log(`[ModelCascade]  Rate-limit switch threshold : ${RATE_LIMIT_WAIT_THRESHOLD_MS}ms  (RATE_LIMIT_WAIT_THRESHOLD_MS)`);
  console.log('[ModelCascade] ══════════════════════════════════════════════\n');
}

module.exports = {
  callWithCascade,
  getModelsForTier,
  logAllChains,
};
