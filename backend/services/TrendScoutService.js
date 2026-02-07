const { tavily } = require("@tavily/core");
const TrendScoutResponse = require('../models/TrendScoutResponse');

/**
 * TrendScoutService (2026 Enterprise Edition)
 * Uses Tavily AI Search with strict source filtering to discover high-signal industry trends.
 * Prioritizes official documentation and migration guides over generic blog spam.
 */

// Cache trends in memory for 24 hours
const trendCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

let tvly = null;

// Lazy initialization
function initializeTavily() {
  if (!tvly && process.env.TAVILY_API_KEY) {
    tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });
  }
  return tvly;
}

/**
 * Helper: Determine if a URL is a high-trust source
 */
function isHighTrustSource(url) {
  const highTrustMarkers = ['docs.', '.org', '.dev', 'github.com', 'aws.amazon.com', 'azure.microsoft.com', 'cloud.google.com'];
  return highTrustMarkers.some(marker => url.includes(marker));
}

/**
 * THE SCOUT
 * Active Reconnaissance for Career Trends
 */
exports.getCareerTrends = async (careerName) => {
  // 1. Check Cache
  const cacheKey = careerName.toLowerCase().trim();
  if (trendCache.has(cacheKey)) {
    const { timestamp, data } = trendCache.get(cacheKey);
    if (Date.now() - timestamp < CACHE_TTL) {
      console.log(`⚡ [Scout] Using cached trends for "${careerName}" (${Math.round((Date.now() - timestamp) / 1000 / 60)} mins old)`);
      return data;
    } else {
      trendCache.delete(cacheKey);
    }
  }

  console.log(`🔭 [Scout] Searching live web for 2026 trends in: "${careerName}"`);

  const tavilyClient = initializeTavily();
  if (!tavilyClient) {
    console.warn(`⚠️ [Scout] Tavily API key not configured. Skipping.`);
    return "";
  }

  try {
    // 2. AI-Optimized Query Strategy
    // IMPROVEMENT: Query now explicitly asks for "Enterprise vs Startup" and "Hiring standards"
    // to capture both legacy stability and modern innovation.
    const query = `
      "${careerName}" roadmap 2026 industry standards
      "${careerName}" required skills enterprise vs startup 2025
      "${careerName}" most in-demand frameworks hiring report 2026
      deprecated tools list for "${careerName}" 2026
      legacy vs modern stack for "${careerName}"
    `.replace(/\n/g, " ");

    const searchDepth = "advanced";
    
    // 3. Execute Search with Noise Filtering
    const response = await tavilyClient.search(query, {
      search_depth: searchDepth,
      max_results: 7, // Increased to capture more signal
      include_answer: true,
      exclude_domains: [
        "linkedin.com", "pinterest.com", "quora.com", "reddit.com", 
        "facebook.com", "instagram.com", "tiktok.com"
      ]
    });

    // --- DB LOGGING (Fire & Forget) ---
    TrendScoutResponse.create({
      careerName: careerName.trim(),
      query,
      rawResponse: response,
      answer: response.answer || '',
      resultCount: response.results?.length || 0,
      sources: (response.results || []).map(r => ({
        title: r.title,
        url: r.url,
        content: r.content?.substring(0, 500),
        score: r.score
      })),
      success: true
    }).catch(err => console.warn(`⚠️ [Scout] DB Log failed: ${err.message}`));
    // ----------------------------------

    // 4. Synthesize Intelligent Context
    let trendContext = `\n### 2026 MARKET SIGNAL (LIVE DATA - ${new Date().toISOString().split('T')[0]})\n`;
    
    if (response.answer) {
      trendContext += `**Executive Summary:** ${response.answer}\n\n`;
    }

    trendContext += `**High-Signal References:**\n`;
    
    if (response.results && response.results.length > 0) {
      response.results.forEach((r, idx) => {
        // Flag official docs to guide the LLM's trust
        const trustLabel = isHighTrustSource(r.url) ? "[OFFICIAL/HIGH TRUST]" : "[GENERAL]";
        const snippet = r.content ? r.content.substring(0, 300).trim() : 'No content available.';
        
        trendContext += `${idx + 1}. ${trustLabel} **${r.title}**\n   "${snippet}..."\n   Source: ${r.url}\n\n`;
      });
    }

    // 5. Update Cache
    trendCache.set(cacheKey, { timestamp: Date.now(), data: trendContext });
    
    console.log(`✅ [Scout] Found ${response.results?.length || 0} high-quality sources.`);
    return trendContext;

  } catch (error) {
    console.warn(`⚠️ [Scout] Search failed: ${error.message}`);
    
    // Log failure
    TrendScoutResponse.create({
      careerName,
      query: "ERROR_LOG",
      rawResponse: { error: error.message },
      success: false
    }).catch(() => {});

    return ""; // Fail gracefully
  }
};

exports.clearTrendCache = () => {
  const size = trendCache.size;
  trendCache.clear();
  return { cleared: size };
};

exports.getCacheStats = () => {
  return {
    totalEntries: trendCache.size,
    entries: Array.from(trendCache.entries()).map(([k, v]) => ({
      career: k,
      ageMinutes: Math.round((Date.now() - v.timestamp) / 60000)
    }))
  };
};