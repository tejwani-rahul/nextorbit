const Skill = require('../models/Skill');
const { generateEmbedding } = require('../utils/embeddingService');

/**
 * Skill Semantic Search Service
 * Uses 3-Layer Matching Strategy (following Career Search patterns):
 * 
 * Layer 1: Exact Name/Alias Match (0ms) - Instant return
 * Layer 2: Embedding Generation (50ms) - Convert query to vector  
 * Layer 3: Vector Search (100ms) - MongoDB Atlas semantic search
 * 
 * Decision Gates:
 * - Score > 0.85: Auto-accept (strong match)
 * - Score > 0.75: Ambiguous (show top 3 options) 
 * - Score < 0.75: No match (generate new)
 */

/**
 * Normalize text for consistent matching
 */
const normalize = (str) => str.toLowerCase().trim();

/**
 * Generate search aliases for a skill name
 */
const generateSkillAliases = (skillName) => {
  const normalized = normalize(skillName);
  const aliases = [normalized];
  
  // Add common variations
  const words = normalized.split(/\s+/);
  
  // Single word skills
  if (words.length === 1) {
    aliases.push(`${normalized} programming`);
    aliases.push(`${normalized} development`);
    aliases.push(`learn ${normalized}`);
  }
  
  // Multi-word skills 
  if (words.length > 1) {
    // Add abbreviated forms
    const acronym = words.map(w => w[0]).join('');
    if (acronym.length >= 2) {
      aliases.push(acronym);
    }
    
    // Add without common words
    const filtered = words.filter(w => !['programming', 'development', 'language', 'framework'].includes(w));
    if (filtered.length !== words.length) {
      aliases.push(filtered.join(' '));
    }
  }
  
  // Technology-specific aliases
  const techMappings = {
    'javascript': ['js', 'ecmascript', 'node', 'nodejs'],
    'typescript': ['ts'],
    'python': ['py'],
    'machine learning': ['ml', 'artificial intelligence', 'ai'],
    'data science': ['ds', 'analytics'],
    'web development': ['web dev', 'frontend', 'backend'],
    'react': ['reactjs', 'react.js'],
    'vue': ['vuejs', 'vue.js'],
    'angular': ['angularjs']
  };
  
  Object.entries(techMappings).forEach(([key, values]) => {
    if (normalized.includes(key)) {
      values.forEach(alias => {
        aliases.push(alias);
        aliases.push(normalized.replace(key, alias));
      });
    }
  });
  
  return [...new Set(aliases)];
};

/**
 * Fallback text search when embedding fails
 */
const fallbackTextSearch = async (input) => {
  console.log(`   🔄 Fallback: Using text search for "${input}"`);
  
  try {
    const results = await Skill.find({
      $or: [
        { name: { $regex: input, $options: 'i' } },
        { description: { $regex: input, $options: 'i' } },
        { category: { $regex: input, $options: 'i' } },
        { 'aliases': { $in: [input] } }
      ]
    }).limit(5);
    
    if (results.length === 0) {
      return { status: 'NO_MATCH', data: null, score: null, matches: [] };
    }
    
    // Simple text matching score
    const scoredResults = results.map(skill => {
      const nameMatch = skill.name.toLowerCase().includes(input) ? 0.4 : 0;
      const descMatch = skill.description.toLowerCase().includes(input) ? 0.3 : 0;
      const catMatch = skill.category.toLowerCase().includes(input) ? 0.2 : 0;
      const aliasMatch = skill.aliases && skill.aliases.some(a => a.includes(input)) ? 0.5 : 0;
      
      return {
        ...skill.toObject(),
        score: nameMatch + descMatch + catMatch + aliasMatch
      };
    });
    
    scoredResults.sort((a, b) => b.score - a.score);
    const bestMatch = scoredResults[0];
    
    if (bestMatch.score > 0.5) {
      return { status: 'MATCH', data: bestMatch, score: bestMatch.score, matches: [bestMatch] };
    } else {
      return { status: 'AMBIGUOUS', data: null, score: bestMatch.score, matches: scoredResults.slice(0, 3) };
    }
    
  } catch (error) {
    console.error(`   ❌ Fallback text search failed:`, error.message);
    return { status: 'NO_MATCH', data: null, score: null, matches: [] };
  }
};

/**
 * THE 3-LAYER SKILL SEMANTIC SEARCH
 * 
 * @param {string} userInput - Raw user query (e.g., "python programming", "machine learning")
 * @param {number} threshold - Similarity threshold (default 0.80)
 * @returns {Promise<Object>} - { status, data, score, matches }
 * 
 * Status Types:
 * - EXACT: Found via name/alias match (Layer 1)
 * - MATCH: Strong semantic match (score > threshold)
 * - AMBIGUOUS: Multiple good matches (score > threshold-0.1, < threshold)
 * - NO_MATCH: No good match found (score < threshold-0.1)
 */
exports.semanticSkillSearch = async (userInput, threshold = 0.80) => {
  if (!userInput || !userInput.trim()) {
    return { status: 'NO_MATCH', data: null, score: null, matches: [] };
  }

  const normalizedInput = normalize(userInput);
  console.log(`🔍 [Skill Search] Query: "${normalizedInput}"`);

  // ========================================
  // LAYER 1: EXACT NAME/ALIAS MATCH (Fastest)
  // ========================================
  console.log(`   Layer 1: Checking exact names and aliases...`);
  
  const exactMatch = await Skill.findOne({
    $or: [
      { name: { $regex: `^${normalizedInput}$`, $options: 'i' } },
      { 'aliases': normalizedInput }
    ]
  });

  if (exactMatch) {
    console.log(`   ✅ EXACT MATCH: "${exactMatch.name}"`);
    return {
      status: 'EXACT',
      data: exactMatch,
      score: 1.0,
      matches: [exactMatch]
    };
  }

  console.log(`   ❌ No exact match found`);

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
    return await fallbackTextSearch(normalizedInput);
  }

  // ========================================
  // LAYER 3: VECTOR SEARCH (MongoDB Atlas)
  // ========================================
  console.log(`   Layer 3: Running vector search...`);

  try {
    // Check if vector search index exists and use it, otherwise fall back to text search
    const results = await Skill.aggregate([
      {
        $vectorSearch: {
          index: 'skill_vector_index', // Must be created in Atlas
          path: 'intentVector',
          queryVector: userEmbedding,
          numCandidates: 50,
          limit: 5
        }
      },
      {
        $project: {
          name: 1,
          description: 1,
          category: 1,
          icon: 1,
          enrollmentCount: 1,
          trending: 1,
          keySkillAreas: 1,
          totalEstimatedTime: 1,
          score: { $meta: 'vectorSearchScore' }
        }
      }
    ]);

    console.log(`   Found ${results.length} semantic matches`);

    if (results.length === 0) {
      console.log(`   ❌ NO_MATCH: No semantic matches found, falling back to text search`);
      return await fallbackTextSearch(normalizedInput);
    }

    // Log top matches with scores
    results.forEach((r, i) => {
      console.log(`      ${i + 1}. "${r.name}" - Score: ${r.score.toFixed(3)}`);
    });

    const bestMatch = results[0];
    const bestScore = bestMatch.score;

    // ========================================
    // DECISION GATES
    // ========================================

    // GATE 1: Strong Match (Auto-Accept)
    if (bestScore > threshold) {
      console.log(`   ✅ STRONG MATCH (score: ${bestScore.toFixed(3)})`);
      // Fetch the full document to get all fields
      const fullDoc = await Skill.findById(bestMatch._id);
      return {
        status: 'MATCH',
        data: fullDoc || bestMatch,
        score: bestScore,
        matches: [bestMatch]
      };
    }

    // GATE 2: Ambiguous (Multiple Options)  
    if (bestScore > (threshold - 0.10)) {
      console.log(`   ⚠️ AMBIGUOUS (score: ${bestScore.toFixed(3)})`);
      const ambiguousMatches = results.filter(r => r.score > (threshold - 0.15)).slice(0, 3);
      return {
        status: 'AMBIGUOUS',
        data: null,
        score: bestScore,
        matches: ambiguousMatches
      };
    }

    // GATE 3: No Match
    console.log(`   ❌ NO_MATCH (best score: ${bestScore.toFixed(3)} < ${threshold})`);
    return { status: 'NO_MATCH', data: null, score: bestScore, matches: results.slice(0, 3) };

  } catch (error) {
    console.error(`   ❌ Vector search failed:`, error.message);
    
    // If vector search fails (e.g., index not set up), fall back to text search
    if (error.message.includes('index') || error.message.includes('vectorSearch')) {
      console.log(`   🔄 Vector index not available, using text search fallback`);
      return await fallbackTextSearch(normalizedInput);
    }
    
    throw error;
  }
};

/**
 * Get skill by exact name (used for enrollment flows)
 */
exports.getSkillByName = async (skillName) => {
  const normalized = normalize(skillName);
  
  const skill = await Skill.findOne({
    $or: [
      { name: { $regex: `^${normalized}$`, $options: 'i' } },
      { 'aliases': normalized }
    ]
  });
  
  return skill;
};

/**
 * Generate and store embeddings for existing skills (migration/update utility)
 */
exports.generateSkillEmbeddings = async () => {
  console.log(`🔄 [Skill Search] Generating embeddings for existing skills...`);
  
  const skills = await Skill.find({ 
    $or: [
      { intentVector: { $exists: false } },
      { intentVector: { $size: 0 } }
    ]
  });
  
  console.log(`   Found ${skills.length} skills needing embeddings`);
  
  for (const skill of skills) {
    try {
      // Create embedding text from skill data
      const embeddingText = [
        skill.name,
        skill.description,
        skill.category,
        ...(skill.keySkillAreas || []),
        ...(skill.aliases || [])
      ].join(' ');
      
      const embedding = await generateEmbedding(embeddingText);
      
      // Generate aliases if not present
      if (!skill.aliases || skill.aliases.length === 0) {
        skill.aliases = generateSkillAliases(skill.name);
      }
      
      skill.intentVector = embedding;
      await skill.save();
      
      console.log(`   ✅ Generated embedding for "${skill.name}"`);
      
      // Add small delay to avoid rate limits
      await new Promise(resolve => setTimeout(resolve, 100));
      
    } catch (error) {
      console.error(`   ❌ Failed to generate embedding for "${skill.name}":`, error.message);
    }
  }
  
  console.log(`🎉 [Skill Search] Embedding generation complete`);
};

/**
 * Update skill search tags and aliases (optimization utility)
 */
exports.updateSkillSearchMetadata = async (skillId, additionalTags = [], additionalAliases = []) => {
  const skill = await Skill.findById(skillId);
  if (!skill) throw new Error('Skill not found');
  
  // Generate base aliases
  const baseAliases = generateSkillAliases(skill.name);
  
  // Merge with additional ones
  const allAliases = [...new Set([...baseAliases, ...additionalAliases])];
  const allTags = [...new Set([...(skill.searchTags || []), ...additionalTags])];
  
  skill.aliases = allAliases;
  skill.searchTags = allTags;
  
  await skill.save();
  
  console.log(`✅ Updated search metadata for "${skill.name}"`);
  return skill;
};