  const CareerRoadmapConfiguration = require('../../models/CareerRoadmapConfiguration');
const { callRoadmapLLM, parseJSONResponse } = require('../../services/roadmapLLMService');
const { generateSearchTags } = require('../../utils/stringSimilarity');
const { semanticCareerSearch, getCareerByName } = require('../../services/semanticSearchService');
const { generateEmbedding } = require('../../utils/embeddingService');

/**
 * Career Configuration Controller
 * Handles career analysis, semantic search, and career configuration caching
 * 
 * Responsibility: "What is this career?"
 * Models: CareerRoadmapConfiguration
 * Features: Semantic search, LLM analysis, aliases, embeddings
 */

/**
 * POST /api/career/analyze
 * Analyze career with SEMANTIC SEARCH (3-Layer Matching)
 * 
 * Flow:
 * 1. Layer 1: Exact alias match (0ms) - Instant return
 * 2. Layer 2: Generate embedding (50ms) - Convert to vector
 * 3. Layer 3: Vector search (100ms) - Semantic similarity
 * 
 * Decision Gates:
 * - Score > 0.90: AUTO-ACCEPT (strong match)
 * - Score > 0.75: AMBIGUOUS (show options)
 * - Score < 0.75: NO MATCH (generate new)
 */
exports.analyzeCareer = async (req, res) => {
  try {
    const { careerName, selectedCareer, forceNew } = req.body;

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    console.log(`🔍 [Analyze] Received request for: "${careerName}"${forceNew ? ' (FORCE NEW)' : ''}`);

    // If user manually selected from ambiguous results
    if (selectedCareer) {
      console.log(`✅ [Manual Selection] User chose: "${selectedCareer}"`);
      const career = await getCareerByName(selectedCareer);
      
      if (career) {
        await CareerRoadmapConfiguration.updateOne(
          { _id: career._id },
          { $inc: { usageCount: 1 } }
        );

        return res.json({
          success: true,
          data: {
            correctedName: career.canonicalName,
            fundamentals: career.fundamentals || [],
            domains: career.domains || {},
            dependencies: career.dependencies || {},
            suggestedTools: career.suggestedTools || {},
            reasoning: career.reasoning || '',
            isCached: true,
            matchType: 'manual'
          }
        });
      }
    }

    // If user explicitly wants to create a new career, skip semantic search
    if (forceNew) {
      console.log(`🆕 [Force New] Skipping semantic search, generating with LLM...`);
      // Jump directly to LLM generation (CASE D logic)
    } else {
      // SEMANTIC SEARCH: Use 3-layer matching
      const searchResult = await semanticCareerSearch(careerName);

      // CASE A: EXACT MATCH (Layer 1 - Alias)
      if (searchResult.status === 'EXACT') {
        console.log(`✅ [Exact Match] Found via alias: "${searchResult.data.canonicalName}"`);
        
        await CareerRoadmapConfiguration.updateOne(
          { _id: searchResult.data._id },
          { $inc: { usageCount: 1 } }
        );

        return res.json({
          success: true,
          data: {
            correctedName: searchResult.data.canonicalName,
            fundamentals: searchResult.data.fundamentals || [],
            domains: searchResult.data.domains || {},
            dependencies: searchResult.data.dependencies || {},
            suggestedTools: searchResult.data.suggestedTools || {},
            reasoning: searchResult.data.reasoning || '',
            isCached: true,
            matchType: 'exact'
          }
        });
      }

      // CASE B: STRONG SEMANTIC MATCH (Layer 3 - Vector Search)
      if (searchResult.status === 'MATCH') {
        console.log(`✅ [Semantic Match] "${careerName}" -> "${searchResult.data.canonicalName}" (score: ${searchResult.score.toFixed(3)})`);
        
        await CareerRoadmapConfiguration.updateOne(
          { _id: searchResult.data._id },
          { $inc: { usageCount: 1 } }
      );

      return res.json({
        success: true,
        data: {
          correctedName: searchResult.data.canonicalName,
          fundamentals: searchResult.data.fundamentals || [],
          domains: searchResult.data.domains || {},
          dependencies: searchResult.data.dependencies || {},
          suggestedTools: searchResult.data.suggestedTools || {},
          reasoning: searchResult.data.reasoning || '',
          isCached: true,
          matchType: 'semantic',
          score: searchResult.score
        }
      });
    }

      // CASE C: AMBIGUOUS (Multiple good matches)
      if (searchResult.status === 'AMBIGUOUS') {
        console.log(`🤔 [Ambiguous] Found ${searchResult.matches.length} potential matches`);
        
        return res.json({
          success: true,
          needsConfirmation: true,
          ambiguous: {
            original: careerName,
            matches: searchResult.matches.map(m => ({
              name: m.canonicalName,
              score: m.score,
              fundamentals: m.fundamentals?.slice(0, 3),
              reasoning: m.reasoning
            })),
            message: searchResult.message
          }
        });
      }
    } // End of semantic search block (skipped when forceNew)

    // CASE D: NO MATCH or FORCE NEW (Generate new with LLM)
    console.log(`🤖 [${forceNew ? 'Force New' : 'No Match'}] Generating new career with LLM: "${careerName}"`);

    const prompt = `Act as a Senior Career Architect. Analyze the career path: "${careerName}".

IMPORTANT: If the career name has spelling errors, correct them (e.g., "Data Sciecne" -> "Data Science").

1. Identify 3-5 distinct "Tech Domains" relevant to this career (e.g., for 'Data Science' -> 'Languages', 'Visualization', 'ML Models'; for 'Full Stack' -> 'Frontend', 'Backend', 'DevOps').
2. For each domain, list 4-6 industry-standard tools/technologies.
3. Identify "Fundamentals" that are absolute prerequisites (e.g., Math, Logic, Basic Coding).
4. Define "Dependencies": precise rules where choosing one tool requires knowing another (e.g., "React" requires "JavaScript").

Return strict JSON:
{
  "canonicalName": "Corrected Title Case Career Name",
  "fundamentals": ["Fundamental 1", "Fundamental 2"],
  "domains": {
     "Domain Name 1": ["Tool A", "Tool B"],
     "Domain Name 2": ["Tool C", "Tool D"]
  },
  "dependencies": {
     "Tool A": ["Fundamental 1"], 
     "Tool C": ["Tool B"]
  },
  "suggestedTools": {
     "Domain Name 1": ["Tool A"],
     "Domain Name 2": ["Tool C"]
  },
  "reasoning": "Brief 1 sentence explanation."
}`;

    const systemPrompt = 'You are a JSON-only API. Output strict JSON. No Markdown, no explanations outside JSON.';

    const llmResponse = await callRoadmapLLM(prompt, { 
      systemPrompt,
      model: process.env.CareerConfig_MODEL || 'openrouter/free',
      temperature: 0.2,
      maxTokens: 8000 
    });

    const analysis = parseJSONResponse(llmResponse);

    // Validate structure
    if (!analysis.canonicalName || !analysis.domains || !analysis.fundamentals) {
      throw new Error('LLM returned invalid structure');
    }

    console.log(`✅ [LLM] Analyzed "${careerName}" -> Corrected to: "${analysis.canonicalName}"`);

    // Generate aliases and embedding for the new career
    const aliases = new Set();
    aliases.add(analysis.canonicalName.toLowerCase());
    aliases.add(careerName.toLowerCase().trim());
    
    // Generate search tags
    const searchTags = generateSearchTags(analysis.canonicalName);
    searchTags.forEach(tag => aliases.add(tag.toLowerCase()));

    // Generate embedding for semantic search
    let intentVector = null;
    try {
      intentVector = await generateEmbedding(analysis.canonicalName);
      console.log(`🧠 [Embedding] Generated vector for new career (${intentVector.length}D)`);
    } catch (embeddingError) {
      console.warn(`⚠️ [Embedding] Failed to generate vector: ${embeddingError.message}`);
    }

    // Save to Tier 1 Cache with semantic search fields
    const newConfig = await CareerRoadmapConfiguration.create({
      canonicalName: analysis.canonicalName,
      aliases: Array.from(aliases),
      searchTags,
      intentVector,
      status: 'active',
      fundamentals: analysis.fundamentals,
      domains: analysis.domains,
      dependencies: analysis.dependencies || {},
      suggestedTools: analysis.suggestedTools || {},
      reasoning: analysis.reasoning,
      usageCount: 1
    });

    console.log(`💾 [Tier 1 Cache] Saved configuration for: ${newConfig.canonicalName}`);
    console.log(`   Aliases: ${newConfig.aliases.length}, Vector: ${intentVector ? 'Yes' : 'No'}`);

    // Return configuration
    res.json({
      success: true,
      data: {
        correctedName: analysis.canonicalName,
        fundamentals: analysis.fundamentals,
        domains: analysis.domains,
        dependencies: analysis.dependencies || {},
        suggestedTools: analysis.suggestedTools || {},
        reasoning: analysis.reasoning,
        isCached: false,
        matchType: 'new'
      }
    });

  } catch (error) {
    console.error('❌ [Career Analysis] Error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze career',
      details: error.message 
    });
  }
};

/**
 * POST /api/career/resolve
 * Resolve a career name to its canonical form (for batch operations)
 */
exports.resolveCareer = async (req, res) => {
  try {
    const { careerName } = req.body;

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    const searchResult = await semanticCareerSearch(careerName);

    if (searchResult.status === 'EXACT' || searchResult.status === 'MATCH') {
      return res.json({
        success: true,
        canonicalName: searchResult.data.canonicalName,
        matchType: searchResult.status.toLowerCase()
      });
    }

    return res.json({
      success: false,
      message: 'No match found'
    });

  } catch (error) {
    console.error('❌ [Career Resolve] Error:', error);
    res.status(500).json({ 
      error: 'Failed to resolve career',
      details: error.message 
    });
  }
};

/**
 * GET /api/career/:id
 * Get career configuration by ID
 */
exports.getCareerById = async (req, res) => {
  try {
    const { id } = req.params;

    const career = await CareerRoadmapConfiguration.findById(id);

    if (!career) {
      return res.status(404).json({ error: 'Career not found' });
    }

    res.json({
      success: true,
      data: {
        canonicalName: career.canonicalName,
        fundamentals: career.fundamentals,
        domains: career.domains,
        dependencies: career.dependencies,
        suggestedTools: career.suggestedTools,
        reasoning: career.reasoning,
        aliases: career.aliases,
        usageCount: career.usageCount
      }
    });

  } catch (error) {
    console.error('❌ [Get Career] Error:', error);
    res.status(500).json({ 
      error: 'Failed to get career',
      details: error.message 
    });
  }
};
