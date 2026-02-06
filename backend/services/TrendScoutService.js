const { tavily } = require("@tavily/core");
const TrendScoutResponse = require('../models/TrendScoutResponse');

/**
 * TrendScoutService
 * Uses Tavily AI Search to discover the latest industry trends and tech stacks
 * Provides real-time context to prevent LLM from suggesting outdated technologies
 * Stores all raw responses in database for analytics and auditing
 */

// Cache trends in memory for 24 hours so we don't burn API credits on "React" 100 times a day
const trendCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

let tvly = null;

// Lazy initialization to prevent crash if API key not set
function initializeTavily() {
  if (!tvly && process.env.TAVILY_API_KEY) {
    tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });
  }
  return tvly;
}

/**
 * THE SCOUT
 * Goes out to the internet to find what is actually happening in 2026.
 * Searches for trending tools, frameworks, and best practices for a given career.
 * 
 * @param {string} careerName - The career to research (e.g., "Full Stack Developer")
 * @returns {Promise<string>} Formatted trend context string for LLM injection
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
      console.log(`🔄 [Scout] Cache expired for "${careerName}", refreshing...`);
      trendCache.delete(cacheKey);
    }
  }

  console.log(`🔭 [Scout] Searching live web for 2026 trends in: "${careerName}"`);

  // 2. Check if Tavily is configured
  const tavilyClient = initializeTavily();
  if (!tavilyClient) {
    console.warn(`⚠️ [Scout] Tavily API key not configured. Skipping trend research.`);
    return ""; // Return empty string so the flow doesn't break
  }

  try {
    // 3. Perform AI-Optimized Search
    // We explicitly ask for "2025/2026" and "tools" to guide the search engine
    const query = `Top emerging tools technologies and frameworks for ${careerName} in 2026 industry trends best practices`;
    const searchDepth = "advanced"
    const response = await tavilyClient.search(query, {
      search_depth: searchDepth, // "advanced" costs more credits, "basic" is fine
      max_results: 5,
      include_answer: true, // Asks Tavily to generate a short summary answer
      include_domains: [], // Empty array = search all domains
      exclude_domains: [] // Can filter out spammy sites if needed
    });

    // --- DATABASE STORAGE: Save raw response ---
    try {
      await TrendScoutResponse.create({
        careerName: careerName.trim(),
        query,
        rawResponse: response,
        answer: response.answer || '',
        resultCount: response.results?.length || 0,
        sources: (response.results || []).map(r => ({
          title: r.title,
          url: r.url,
          content: r.content?.substring(0, 500), // Store first 500 chars
          score: r.score
        })),
        searchDepth: searchDepth || "basic",
        success: true
      });
      console.log(`💾 [Scout] Stored raw response for "${careerName}" in database`);
    } catch (dbError) {
      console.warn(`⚠️ [Scout] Failed to store response in database: ${dbError.message}`);
      // Don't throw - continue even if DB storage fails
    }
    // --- END DATABASE STORAGE ---

    // 4. Synthesize Context
    // We want a tight string to inject into the LLM prompt
    let trendContext = `\n---------------------------------------------------------\nREAL-TIME MARKET INTELLIGENCE (LIVE WEB SEARCH - ${new Date().toISOString().split('T')[0]}):\n`;
    
    if (response.answer) {
      trendContext += `\nINDUSTRY SUMMARY:\n${response.answer}\n`;
    }

    // Add bullet points from top results with sources
    if (response.results && response.results.length > 0) {
      trendContext += `\nTOP SOURCES:\n`;
      response.results.forEach((r, idx) => {
        // Truncate content to 200 chars to avoid token bloat
        const snippet = r.content ? r.content.substring(0, 200).trim() : '';
        trendContext += `${idx + 1}. "${r.title}"\n   ${snippet}...\n   [${r.url}]\n`;
      });
    }
    
    trendContext += `---------------------------------------------------------\n`;
    trendContext += `INSTRUCTION: Use the above recent data to UPDATE your technology recommendations.\n`;
    trendContext += `Prioritize tools mentioned in the sources. Avoid deprecated or outdated technologies.\n`;
    trendContext += `---------------------------------------------------------\n`;

    // 5. Update Cache
    trendCache.set(cacheKey, { timestamp: Date.now(), data: trendContext });
    
    console.log(`✅ [Scout] Found ${response.results?.length || 0} sources for "${careerName}"`);

    return trendContext;

  } catch (error) {
    console.warn(`⚠️ [Scout] Search failed, falling back to LLM baseline knowledge. Error: ${error.message}`);
    
    // Store error case in database for debugging
    try {
      await TrendScoutResponse.create({
        careerName: careerName.trim(),
        query: `Top emerging tools technologies and frameworks for ${careerName} in 2026 industry trends best practices`,
        rawResponse: { error: error.message },
        success: false,
        errorMessage: error.message
      });
    } catch (dbError) {
      console.warn(`⚠️ [Scout] Failed to store error in database: ${dbError.message}`);
    }
    
    return ""; // Return empty string so the flow doesn't break
  }
};

/**
 * Clear the trend cache (useful for testing or manual refresh)
 */
exports.clearTrendCache = () => {
  const size = trendCache.size;
  trendCache.clear();
  console.log(`🧹 [Scout] Cleared ${size} cached trends`);
  return { cleared: size };
};

/**
 * Get cache statistics
 */
exports.getCacheStats = () => {
  const entries = Array.from(trendCache.entries()).map(([key, value]) => ({
    career: key,
    age: Math.round((Date.now() - value.timestamp) / 1000 / 60), // minutes
    expiresIn: Math.round((CACHE_TTL - (Date.now() - value.timestamp)) / 1000 / 60) // minutes
  }));
  
  return {
    totalEntries: trendCache.size,
    cacheTTL: CACHE_TTL / 1000 / 60, // minutes
    entries
  };
};
