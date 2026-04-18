/**
 * TrendScoutService v3.0 (2026)
 * 
 * Uses Tavily AI Search with source quality scoring to discover
 * high-signal industry trends for career configuration generation.
 * 
 * Architecture:
 * - In-memory Map cache (24h TTL) — swap to Redis when cross-process persistence is needed
 * - 5 targeted search queries per career (roadmap, hiring, deprecated, enterprise/startup, emerging)
 * - 4-tier source quality scoring (Official > Industry > General > Spam)
 * - Fire-and-forget DB logging to TrendScoutResponse model
 * - Structured signal extraction to reduce LLM cognitive load
 */

const { tavily } = require("@tavily/core");
const TrendScoutResponse = require('../models/TrendScoutResponse');
const { callWithCascade, parseJSONResponse } = require('./roadmapLLMService');

// Trend signal model selection is handled by the TREND_SIGNAL cascade tier in modelCascade.js

// ────────────────────────────────────────
// IN-MEMORY CACHE (Redis-ready interface)
// ────────────────────────────────────────
const trendCache = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

let tvly = null;

function initializeTavily() {
  if (!tvly && process.env.TAVILY_API_KEY) {
    tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });
  }
  return tvly;
}

/**
 * Source Quality Scoring — 4-tier system
 * Higher score = more trustworthy for LLM context injection
 */
const SOURCE_QUALITY_TIERS = {
  TIER_1_OFFICIAL: {
    score: 10,
    domains: [
      'docs.', '.dev', 'developer.', 'github.com', 
      'aws.amazon.com', 'cloud.google.com', 'azure.microsoft.com',
      'nodejs.org', 'reactjs.org', 'vuejs.org', 'python.org',
      'kubernetes.io', 'docker.com', 'typescriptlang.org'
    ]
  },
  TIER_2_INDUSTRY: {
    score: 8,
    domains: [
      'stackoverflow.com', 'dev.to', 'medium.com',
      'hackernews.ycombinator.com', 'techcrunch.com',
      'infoq.com', 'martinfowler.com', 'roadmap.sh',
      'theserverside.com', 'smashingmagazine.com'
    ]
  },
  TIER_3_AGGREGATORS: {
    score: 5,
    domains: [
      'reddit.com/r/programming', 'news.ycombinator.com'
    ]
  },
  TIER_0_SPAM: {
    score: 0,
    domains: [
      'linkedin.com', 'pinterest.com', 'quora.com',
      'facebook.com', 'instagram.com', 'tiktok.com',
      '.tutort.', 'udemy.com', 'coursera.org'
    ]
  }
};

function scoreSource(url) {
  const lowerUrl = url.toLowerCase();

  for (const [tier, config] of Object.entries(SOURCE_QUALITY_TIERS)) {
    if (config.domains.some(domain => lowerUrl.includes(domain))) {
      return { tier, score: config.score };
    }
  }

  return { tier: 'TIER_4_UNKNOWN', score: 3 };
}

/**
 * Generate targeted search queries for a career
 * 5 queries covering different signal types
 */
function generateSearchQueries(careerName) {
  const currentYear = new Date().getFullYear();
  const lastYear = currentYear - 1;

  return [
    {
      query: `"${careerName}" roadmap ${currentYear} industry standards`,
      priority: 'HIGH',
      purpose: 'Current best practices'
    },
    {
      query: `"${careerName}" required skills hiring trends ${currentYear}`,
      priority: 'HIGH',
      purpose: 'Job market demands'
    },
    {
      query: `"${careerName}" deprecated tools legacy stack ${lastYear} ${currentYear}`,
      priority: 'MEDIUM',
      purpose: 'Tools to avoid'
    },
    {
      query: `"${careerName}" enterprise vs startup tech stack ${currentYear}`,
      priority: 'MEDIUM',
      purpose: 'Context-specific tools'
    },
    {
      query: `"${careerName}" emerging technologies ${currentYear} adoption`,
      priority: 'LOW',
      purpose: 'Future trends'
    },
    {
      query: `"${careerName}" role boundaries what it is NOT common misconceptions vs similar roles`,
      priority: 'MEDIUM',
      purpose: 'Role boundary detection — helps LLM distinguish this career from similar ones'
    }
  ];
}

/**
 * Detect non-English titles using Latin character ratio heuristic.
 * Rejects titles where < 60% of chars are basic Latin (handles titles with
 * colons, slashes, arrows, em-dashes etc. that the old regex rejected).
 */
function isLikelyEnglish(title) {
  if (!title || title.length === 0) return false;
  const latinChars = title.match(/[a-zA-Z]/g);
  return latinChars ? (latinChars.length / title.length) >= 0.5 : false;
}

/**
 * THE SCOUT — Active reconnaissance for career market intelligence
 * 
 * @param {string} careerName - Career to research (e.g. "Full Stack Developer")
 * @returns {Promise<string>} - Formatted markdown intelligence report for LLM injection
 */
exports.getCareerTrends = async (careerName) => {
  const cacheKey = careerName.toLowerCase().trim();

  // 1. Check in-memory cache
  if (trendCache.has(cacheKey)) {
    const { timestamp, data } = trendCache.get(cacheKey);
    if (Date.now() - timestamp < CACHE_TTL_MS) {
      const ageMinutes = Math.round((Date.now() - timestamp) / 60000);
      console.log(`⚡ [Scout] Using cached trends for "${careerName}" (${ageMinutes} mins old)`);
      return data;
    }
    trendCache.delete(cacheKey); // Expired
  }

  console.log(`🔭 [Scout] Searching live web for trends in: "${careerName}"`);

  const tavilyClient = initializeTavily();
  if (!tavilyClient) {
    console.warn(`⚠️ [Scout] Tavily API key not configured. Skipping.`);
    return "";
  }

  try {
    const queries = generateSearchQueries(careerName);
    const allResults = [];
    const seenUrls = new Set();
    let topAnswer = null; // Separate variable — not a property on the array

    // Execute multiple targeted searches
    for (const queryConfig of queries) {
      try {
        console.log(`  🔎 [Query] ${queryConfig.purpose}: "${queryConfig.query}"`);

        const response = await tavilyClient.search(queryConfig.query, {
          search_depth: queryConfig.priority === 'HIGH' ? 'advanced' : 'basic',
          max_results: queryConfig.priority === 'HIGH' ? 5 : 3,
          include_answer: queryConfig.priority === 'HIGH',
          exclude_domains: SOURCE_QUALITY_TIERS.TIER_0_SPAM.domains
        });

        // Capture executive summary from high-priority queries
        if (queryConfig.priority === 'HIGH' && response.answer && !topAnswer) {
          topAnswer = response.answer;
        }

        if (response.results) {
          response.results.forEach(result => {
            if (seenUrls.has(result.url)) return;
            seenUrls.add(result.url);

            const qualityScore = scoreSource(result.url);
            
            if (qualityScore.score > 0 && isLikelyEnglish(result.title)) {
              allResults.push({
                ...result,
                qualityTier: qualityScore.tier,
                qualityScore: qualityScore.score,
                queryPurpose: queryConfig.purpose,
                relevanceScore: result.score || 0.5
              });
            }
          });
        }

      } catch (queryError) {
        console.warn(`  ⚠️ Query failed: ${queryError.message}`);
        continue;
      }
    }

    // Sort by weighted composite: 60% source quality, 40% search relevance
    allResults.sort((a, b) => {
      const scoreA = (a.qualityScore * 0.6) + (a.relevanceScore * 0.4);
      const scoreB = (b.qualityScore * 0.6) + (b.relevanceScore * 0.4);
      return scoreB - scoreA;
    });

    const topResults = allResults.slice(0, 10);

    // ── Synthesize Intelligence Report ──
    let trendContext = `\n### MARKET INTELLIGENCE (LIVE DATA - ${new Date().toISOString().split('T')[0]})\n\n`;
    
    if (topAnswer) {
      trendContext += `**Executive Summary:**\n${topAnswer}\n\n`;
    }

    trendContext += `**High-Quality References (${topResults.length} sources):**\n\n`;

    topResults.forEach((result, idx) => {
      const trustLabel = result.qualityTier === 'TIER_1_OFFICIAL' 
        ? '[OFFICIAL/AUTHORITATIVE]'
        : result.qualityTier === 'TIER_2_INDUSTRY'
        ? '[INDUSTRY SOURCE]'
        : '[GENERAL]';

      const snippet = result.content 
        ? result.content.substring(0, 250).trim().replace(/\s+/g, ' ')
        : 'No preview available';

      trendContext += `${idx + 1}. ${trustLabel} **${result.title}**\n`;
      trendContext += `   Purpose: ${result.queryPurpose}\n`;
      trendContext += `   "${snippet}..."\n`;
      trendContext += `   Source: ${result.url}\n`;
      trendContext += `   Quality: ${result.qualityScore}/10 | Relevance: ${(result.relevanceScore * 100).toFixed(0)}%\n\n`;
    });

    trendContext += `\n**Source Summary:**\n`;
    trendContext += `- Total sources analyzed: ${allResults.length}\n`;
    trendContext += `- Official/Authoritative: ${topResults.filter(r => r.qualityTier === 'TIER_1_OFFICIAL').length}\n`;
    trendContext += `- Industry: ${topResults.filter(r => r.qualityTier === 'TIER_2_INDUSTRY').length}\n`;
    trendContext += `- Coverage: roadmaps, hiring trends, deprecated tools, enterprise vs startup, emerging tech\n`;
    trendContext += `- PRIORITIZE OFFICIAL SOURCES over general sources when making technology decisions.\n`;

    // ── Cache result ──
    trendCache.set(cacheKey, { timestamp: Date.now(), data: trendContext });

    // ── DB log (fire and forget) ──
    TrendScoutResponse.create({
      careerName: careerName.trim(),
      query: queries.map(q => q.query).join(' | '),
      rawResponse: { queries, totalResults: allResults.length, topResults },
      answer: topAnswer || '',
      resultCount: topResults.length,
      sources: topResults.map(r => ({
        title: r.title,
        url: r.url,
        content: r.content?.substring(0, 500),
        score: r.relevanceScore,
        qualityTier: r.qualityTier,
        purpose: r.queryPurpose
      })),
      success: true
    }).catch(err => console.warn(`⚠️ [Scout] DB Log failed: ${err.message}`));

    console.log(`✅ [Scout] Found ${topResults.length} high-quality sources`);
    console.log(`   Official: ${topResults.filter(r => r.qualityTier === 'TIER_1_OFFICIAL').length}, Industry: ${topResults.filter(r => r.qualityTier === 'TIER_2_INDUSTRY').length}`);

    return trendContext;

  } catch (error) {
    console.error(`❌ [Scout] Search failed: ${error.message}`);

    TrendScoutResponse.create({
      careerName,
      query: "ERROR_LOG",
      rawResponse: { error: error.message },
      success: false
    }).catch(() => {});

    return ""; // Fail gracefully — LLM will use its own knowledge
  }
};

/**
 * SIGNAL EXTRACTOR — Pre-process raw trends into structured directives
 * 
 * Reduces LLM cognitive load by converting unstructured market data into
 * explicit instructions (rising/declining tools, versions, role boundaries).
 * 
 * @param {string} careerName - Career being analyzed
 * @param {string} rawTrendContext - Raw markdown report from getCareerTrends()
 * @returns {Promise<object>} - Structured signals for LLM prompt injection
 */
exports.extractTrendSignals = async (careerName, rawTrendContext) => {
  if (!rawTrendContext || rawTrendContext.trim() === '') {
    console.log(`⚡ [SignalExtractor] No trend data to extract for "${careerName}"`);
    return null;
  }

  try {
    console.log(`🔍 [SignalExtractor] Extracting structured signals for "${careerName}"...`);

    const extractionPrompt = `From this market intelligence about "${careerName}", extract structured signals.

RAW DATA:
${rawTrendContext}

Return JSON only:
{
  "risingTools": [{"name": "tool", "version": "x.x if mentioned", "evidence": "quote or paraphrase"}],
  "decliningTools": [{"name": "tool", "reason": "why declining"}],
  "roleDistinctions": ["This role is NOT: X", "Commonly confused with Y but differs by Z"],
  "enterpriseContext": ["tool/practice common in large orgs"],
  "startupContext": ["tool/practice common in startups"],
  "versionSignals": [{"tool": "name", "version": "mentioned version"}]
}

RULES:
- Only extract tools/technologies explicitly mentioned in the data
- risingTools: mentioned as trending, growing, recommended, modern, or in high demand
- decliningTools: described as legacy, deprecated, outdated, or losing popularity
- roleDistinctions: boundaries between this career and similar roles
- versionSignals: specific versions mentioned (e.g., "React 18", "Node 20")
- If a category has no data, return empty array []`;

    const raw = await callWithCascade('TREND_SIGNAL', extractionPrompt, {
      temperature: 0.1,
      maxTokens: 1500,
      systemPrompt: 'You are a precise data extraction system. Output strict JSON only, no markdown or explanations.',
      _label: 'TrendSignal'
    });

    const signals = parseJSONResponse(raw);

    console.log(`✅ [SignalExtractor] Extracted: ${signals.risingTools?.length || 0} rising, ${signals.decliningTools?.length || 0} declining, ${signals.roleDistinctions?.length || 0} distinctions`);

    return signals;

  } catch (error) {
    console.error(`❌ [SignalExtractor] Extraction failed: ${error.message}`);
    return null; // Fail gracefully — generator can work without signals
  }
};

/**
 * Clear in-memory trend cache
 */
exports.clearTrendCache = () => {
  const size = trendCache.size;
  trendCache.clear();
  return { cleared: size };
};

/**
 * Get cache statistics
 */
exports.getCacheStats = () => {
  return {
    totalEntries: trendCache.size,
    entries: Array.from(trendCache.entries()).map(([key, val]) => ({
      career: key,
      ageMinutes: Math.round((Date.now() - val.timestamp) / 60000)
    }))
  };
};