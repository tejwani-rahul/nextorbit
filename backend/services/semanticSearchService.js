const CareerRoadmapConfiguration = require('../models/CareerRoadmapConfiguration');
const { generateEmbedding } = require('../utils/embeddingService');

/**
 * Semantic Career Search Service (Industry Standard)
 * Uses 3-Layer Matching Strategy:
 * 
 * Layer 1: Exact Alias Match (0ms) - Instant return
 * Layer 2: Embedding Generation (50ms) - Convert query to vector
 * Layer 3: Vector Search (100ms) - MongoDB Atlas semantic search
 * 
 * Decision Gates:
 * - Score > 0.90: Auto-accept (strong match)
 * - Score > 0.80: Ambiguous (show top 3 options)
 * - Score < 0.80: No match (generate new)
 */

/**
 * Normalize text for consistent matching
 */
const normalize = (str) => str.toLowerCase().trim();

/**
 * THE 3-LAYER SEMANTIC SEARCH
 * 
 * @param {string} userInput - Raw user query (e.g., "ml engineer", "data scientist")
 * @returns {Promise<Object>} - { status, data, score, matches }
 * 
 * Status Types:
 * - EXACT: Found via alias match (Layer 1)
 * - MATCH: Strong semantic match (score > 0.90)
 * - AMBIGUOUS: Multiple good matches (score > 0.80, < 0.90)
 * - NO_MATCH: No good match found (score < 0.80)
 */
exports.semanticCareerSearch = async (userInput) => {
  if (!userInput || !userInput.trim()) {
    return { status: 'NO_MATCH', data: null, score: null, matches: [] };
  }

  const normalizedInput = normalize(userInput);
  console.log(`🔍 [Semantic Search] Query: "${normalizedInput}"`);

  // ========================================
  // LAYER 1: EXACT ALIAS MATCH (Fastest)
  // ========================================
  console.log(`   Layer 1: Checking exact aliases...`);
  
  const exactMatch = await CareerRoadmapConfiguration.findOne({
    aliases: normalizedInput,
    status: 'active'
  });

  if (exactMatch) {
    console.log(`   ✅ EXACT MATCH via alias: "${exactMatch.canonicalName}"`);
    return {
      status: 'EXACT',
      data: exactMatch,
      score: 1.0,
      matches: [exactMatch]
    };
  }

  console.log(`   ❌ No exact alias match found`);

  // ========================================
  // LAYER 2: GENERATE EMBEDDING
  // ========================================
  console.log(`   Layer 2: Generating embedding...`);
  
  let userEmbedding;
  try {
    userEmbedding = await generateEmbedding(normalizedInput);
    console.log(`   ✅ Generated ${userEmbedding.length}-dimensional vector`);
  } catch (error) {
    console.error(`   ❌ Embedding generation failed:`, error.message);
    // Fallback to basic text search if embedding fails
    return await fallbackTextSearch(normalizedInput);
  }

  // ========================================
  // LAYER 3: VECTOR SEARCH (MongoDB Atlas)
  // ========================================
  console.log(`   Layer 3: Running vector search...`);

  try {
    const results = await CareerRoadmapConfiguration.aggregate([
      {
        $vectorSearch: {
          index: 'career_vector_index', // Must be created in Atlas
          path: 'intentVector',
          queryVector: userEmbedding,
          numCandidates: 100, // Search pool size
          limit: 5 // Return top 5 matches
        }
      },
      {
        $match: {
          status: 'active'
        }
      },
      {
        $project: {
          canonicalName: 1,
          description: 1,
          fundamentals: 1, // Used in AMBIGUOUS display (top 3 items)
          reasoning: 1,    // Used in AMBIGUOUS display
          score: { $meta: 'vectorSearchScore' }
          // Heavy fields (domains, dependencies, recommendedStacks, defaultStack, meta,
          // aliases, searchTags) are intentionally omitted here. For a confirmed MATCH
          // they are fetched in full via findById below, avoiding the cost of transmitting
          // large nested objects for all candidates regardless of outcome.
        }
      }
    ]);

    console.log(`   Found ${results.length} semantic matches`);

    if (results.length === 0) {
      console.log(`   ❌ NO_MATCH: No semantic matches found`);
      return { status: 'NO_MATCH', data: null, score: null, matches: [] };
    }

    // Log top matches with scores
    results.forEach((r, i) => {
      console.log(`      ${i + 1}. "${r.canonicalName}" - Score: ${r.score.toFixed(3)}`);
    });

    const bestMatch = results[0];
    const bestScore = bestMatch.score;

    // ========================================
    // DECISION GATES
    // ========================================

    // GATE 1: Strong Match (Auto-Accept)
    if (bestScore > 0.90) {
      console.log(`   ✅ STRONG MATCH (score: ${bestScore.toFixed(3)})`);
      // Fetch the full document — the slim projection above omits heavy fields
      // (domains, dependencies, recommendedStacks, etc.) that the caller needs.
      const fullDoc = await CareerRoadmapConfiguration.findById(bestMatch._id);
      return {
        status: 'MATCH',
        data: fullDoc || bestMatch, // fallback to slim doc if fetch fails
        score: bestScore,
        matches: [bestMatch]
      };
    }

    // GATE 2: Ambiguous (Multiple Options)
    if (bestScore > 0.80) {
      console.log(`   🤔 AMBIGUOUS (score: ${bestScore.toFixed(3)})`);
      
      // Return top 3 matches for user to choose
      const topMatches = results.slice(0, 3);
      
      return {
        status: 'AMBIGUOUS',
        data: null,
        score: bestScore,
        matches: topMatches,
        message: `Multiple careers match "${userInput}". Please choose one:`
      };
    }

    // GATE 3: Weak Match (No Confidence)
    console.log(`   ❌ NO_MATCH: Best score too low (${bestScore.toFixed(3)})`);
    return {
      status: 'NO_MATCH',
      data: null,
      score: bestScore,
      matches: results.slice(0, 3), // Return weak matches for debugging
      message: `No strong match found for "${userInput}". Would you like to create a new career?`
    };

  } catch (error) {
    console.error(`   ❌ Vector search failed:`, error.message);
    
    // Check if error is due to missing vector index
    if (error.message.includes('$vectorSearch') || error.message.includes('index')) {
      console.error(`   💡 Hint: Create vector search index named "vector_index" in MongoDB Atlas`);
    }
    
    // Fallback to text search
    return await fallbackTextSearch(normalizedInput);
  }
};

/**
 * FALLBACK: Text-based search when vector search fails
 * Uses MongoDB text index as safety net
 */
async function fallbackTextSearch(normalizedInput) {
  console.log(`   🔄 Fallback: Using text search...`);

  try {
    const results = await CareerRoadmapConfiguration.find(
      {
        $text: { $search: normalizedInput },
        status: 'active'
      },
      {
        score: { $meta: 'textScore' }
      }
    )
      .sort({ score: { $meta: 'textScore' } })
      .limit(5);

    if (results.length === 0) {
      return { status: 'NO_MATCH', data: null, score: null, matches: [] };
    }

    console.log(`   Found ${results.length} text matches`);

    // Normalize text scores (0-1 range)
    const normalizedResults = results.map(r => ({
      ...r.toObject(),
      score: Math.min(r.score / 10, 1.0) // Rough normalization
    }));

    const bestMatch = normalizedResults[0];

    if (bestMatch.score > 0.5) {
      return {
        status: 'MATCH',
        data: bestMatch,
        score: bestMatch.score,
        matches: [bestMatch],
        fallback: true
      };
    } else {
      return {
        status: 'NO_MATCH',
        data: null,
        score: bestMatch.score,
        matches: normalizedResults,
        fallback: true
      };
    }
  } catch (error) {
    console.error(`   ❌ Fallback search failed:`, error.message);
    return { status: 'NO_MATCH', data: null, score: null, matches: [] };
  }
}

/**
 * Get career by exact canonical name
 * Used when user manually selects from ambiguous results
 */
exports.getCareerByName = async (canonicalName) => {
  return await CareerRoadmapConfiguration.findOne({
    canonicalName,
    status: 'active'
  });
};

/**
 * Search careers with autocomplete
 * Returns top N matches for typeahead suggestions
 */
exports.searchCareersAutocomplete = async (userInput, limit = 5) => {
  if (!userInput || userInput.trim().length < 2) {
    return [];
  }

  const normalizedInput = normalize(userInput);

  // Try alias prefix match first (fastest)
  const aliasMatches = await CareerRoadmapConfiguration.find({
    aliases: { $regex: `^${normalizedInput}`, $options: 'i' },
    status: 'active'
  })
    .limit(limit)
    .select('canonicalName aliases');

  if (aliasMatches.length > 0) {
    return aliasMatches.map(m => ({
      name: m.canonicalName,
      matchType: 'alias'
    }));
  }

  // Fallback to text search
  const textMatches = await CareerRoadmapConfiguration.find(
    {
      $text: { $search: normalizedInput },
      status: 'active'
    },
    {
      score: { $meta: 'textScore' }
    }
  )
    .sort({ score: { $meta: 'textScore' } })
    .limit(limit)
    .select('canonicalName');

  return textMatches.map(m => ({
    name: m.canonicalName,
    matchType: 'text'
  }));
};
