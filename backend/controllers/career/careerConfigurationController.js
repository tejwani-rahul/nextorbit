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
            description: career.description || '',
            fundamentals: career.fundamentals || [],
            domains: career.domains || {},
            dependencies: career.dependencies || {},
            recommendedStacks: career.recommendedStacks || [],
            defaultStack: career.defaultStack || career.suggestedTools || [],
            meta: career.meta || {},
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
            description: searchResult.data.description || '',
            fundamentals: searchResult.data.fundamentals || [],
            domains: searchResult.data.domains || {},
            dependencies: searchResult.data.dependencies || {},
            recommendedStacks: searchResult.data.recommendedStacks || [],
            defaultStack: searchResult.data.defaultStack || searchResult.data.suggestedTools || [],
            meta: searchResult.data.meta || {},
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
          description: searchResult.data.description || '',
          fundamentals: searchResult.data.fundamentals || [],
          domains: searchResult.data.domains || {},
          dependencies: searchResult.data.dependencies || {},
          recommendedStacks: searchResult.data.recommendedStacks || [],
          defaultStack: searchResult.data.defaultStack || searchResult.data.suggestedTools || [],
          meta: searchResult.data.meta || {},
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
    console.log(`🤖 [${forceNew ? 'Force New' : 'No Match'}] Generating Multi-Path Config for: "${careerName}"`);

    const prompt = `Act as a Principal Career Strategy Consultant. Analyze the career: "${careerName}".

IMPORTANT: If the career name has spelling errors, correct them (e.g., "Data Sciecne" -> "Data Science").

OBJECTIVE:
Create a comprehensive "Skill Tree Configuration" that covers the DIVERSE valid paths within this career.
The goal is to allow user choice (e.g., R vs Python, React vs Vue, AWS vs Azure) while enforcing logic so they build a coherent stack.

---------------------------------------------------------
1. DOMAINS & TOOLS (The Broad Menu) - CRITICAL EXPANSION
Identify 5-8 domains covering the entire professional ecosystem for this career.
- STRICT RULE: You MUST list 4-10 valid, industry-standard options per domain.
- DO NOT limit this to just the "most popular". Include strong alternatives.
- Example: For ML Engineer, include BOTH "Python" and "R" in Languages. Include "Pandas", "Polars", "Spark" in Data Processing.
- Example: For Full Stack, include "React", "Vue", "Svelte" all as valid Frontend options.
- This creates a comprehensive "Menu" so users don't feel constrained.

2. FUNDAMENTALS (The Foundation)
List 4-6 conceptual prerequisites (e.g., "Data Structures", "System Design", "API Design").

3. CAREER ARCHETYPES (The Recommended Paths) - CRITICAL NEW FEATURE
Define 2-3 distinct "Personality/Job Types" within this career.
For each archetype, specify a curated list of tools that forms a coherent, production-ready stack.

   - Archetype 1: The "Standard/Safe" Path (Most common, easiest entry, broadest job market).
   - Archetype 2: The "Enterprise/Scale" Path (Large systems, complex deployments, big tech focus).
   - Archetype 3: The "Specialist/Niche" Path (High performance, specific domain expertise, research-focused).

Each archetype should be 5-8 tools that naturally pair together.

4. FUNDAMENTALS DEPENDENCIES (Basic Prerequisites)
Map hard technical prerequisites only. (e.g., "React" requires "JavaScript").

5. LOGIC ENGINE (The Guardrails) - ENFORCE COHERENCE
Define rules to prevent chaotic selections.

   A. "exclusive_group": User must select only ONE primary tool from this domain.
      (e.g., "Select only one Primary Language").

   B. "requires_tool": If User selects Tool X, they MUST select Tool Y (or one from a category).
      (e.g., If "React" is selected, "CSS/Tailwind" is required).

   C. "incompatible_pair": Tool X and Tool Y rarely go together and should be discouraged.
      (e.g., "R Language" and "Spring Boot" is invalid for this career; "Express.js" and ".NET" don't mix).

   D. "tool_suggestion": Recommend pairings based on best practices (soft constraint, non-blocking).
      (e.g., If "Python" selected, suggest "PyTorch"; if "Java" selected, suggest "PostgreSQL").

---------------------------------------------------------
OUTPUT JSON FORMAT:
{
  "canonicalName": "Title Case Career Name",
  "description": "A 1-sentence definition of the role.",
  "fundamentals": ["Concept A", "Concept B", "Concept C"],
  "domains": {
     "Core Languages": ["Python", "R", "Julia", "C++", "Go"],
     "ML Frameworks": ["TensorFlow", "PyTorch", "Keras", "Scikit-learn", "XGBoost"],
     "Data Processing": ["Pandas", "Polars", "Spark", "Dask", "Polars"],
     "Deployment": ["Docker", "Kubernetes", "AWS SageMaker", "MLFlow"]
  },
  "recommendedStacks": [
     {
        "name": "The ML Engineer (Production)",
        "description": "Focuses on deploying scalable models to production. Best for: Job market, team environments.",
        "tools": ["Python", "PyTorch", "Docker", "Kubernetes", "PostgreSQL"]
     },
     {
        "name": "The Data Scientist (Research)",
        "description": "Focuses on statistical analysis and experimentation. Best for: Academia, research labs.",
        "tools": ["R", "TensorFlow", "Jupyter", "Plotly", "Shiny"]
     },
     {
        "name": "The ML Ops Engineer",
        "description": "Focuses on model deployment, monitoring, and infrastructure. Best for: DevOps teams, ML platforms.",
        "tools": ["Python", "Kubernetes", "MLFlow", "AWS SageMaker", "Jenkins"]
     }
  ],
  "constraints": [
    {
       "type": "exclusive_group",
       "target_domain": "Core Languages",
       "message": "Please select one primary language for your learning path."
    },
    {
       "type": "requires_tool",
       "trigger_tool": "TensorFlow",
       "required_domain": "Core Languages",
       "message": "TensorFlow requires proficiency in a primary language (Python or C++)."
    },
    {
       "type": "incompatible_pair",
       "trigger_tool": "R",
       "incompatible_tool": "Spring Boot",
       "reason": "R and Spring Boot serve different ecosystems and rarely combine in professional settings."
    },
    {
       "type": "tool_suggestion",
       "trigger_tool": "Python",
       "suggested_tools": ["PyTorch", "Pandas"],
       "reason": "Python is most powerful in ML when paired with PyTorch for models and Pandas for data."
    }
  ],
  "dependencies": {
     "PyTorch": ["Python"],
     "Pandas": ["Python"]
  },
  "meta": {
     "complexity": "High/Medium/Low",
     "popularity": "Trending/Stable/Niche"
  },
  "reasoning": "This configuration allows users to choose between Research and Production paths while maintaining industry coherence."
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

    // --- SAFETY NET: ARCHETYPE HYDRATION ---
    // Ensure all tools in recommendedStacks exist in the main domains.
    // If a tool is missing, add it to a generic "Additional Tools" domain 
    // or try to infer its domain if possible.
    
    if (analysis.recommendedStacks && Array.isArray(analysis.recommendedStacks)) {
      const allDomainTools = new Set(
        Object.values(analysis.domains).flat().map(t => t.toLowerCase().trim())
      );

      analysis.recommendedStacks.forEach(stack => {
        if (stack.tools && Array.isArray(stack.tools)) {
           stack.tools.forEach(toolName => {
             const normalizedTool = toolName.toLowerCase().trim();
             
             // If the tool from the stack is NOT in the main domains list...
             if (!allDomainTools.has(normalizedTool)) {
               console.warn(`⚠️ [Hydration] Tool "${toolName}" from stack "${stack.name}" was missing in domains. Adding it.`);
               
               // Fallback: Add to a general category if we can't determine the right one
               // Ideally, the LLM should have done this, but this prevents UI bugs.
               if (!analysis.domains["Additional Recommended Tools"]) {
                 analysis.domains["Additional Recommended Tools"] = [];
               }
               
               // Avoid duplicates in the fallback list
               if (!analysis.domains["Additional Recommended Tools"].includes(toolName)) {
                   analysis.domains["Additional Recommended Tools"].push(toolName);
                   allDomainTools.add(normalizedTool); // Mark as handled
               }
             }
           });
        }
      });
    }
    // --- END SAFETY NET ---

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
      description: analysis.description || '',
      aliases: Array.from(aliases),
      searchTags,
      intentVector,
      status: 'active',
      fundamentals: analysis.fundamentals,
      domains: analysis.domains,
      // ENHANCED: Store both legacy dependencies and new constraint rules
      dependencies: {
        legacy_map: analysis.dependencies || {}, // Backward compatibility
        constraints: analysis.constraints || []  // NEW: Smart validation rules
      },
      recommendedStacks: analysis.recommendedStacks || [], // NEW: Multiple career archetypes
      defaultStack: analysis.defaultStack || [],
      meta: analysis.meta || {},
      reasoning: analysis.reasoning,
      usageCount: 1
    });

    console.log(`💾 [Tier 1 Cache] Saved configuration for: ${newConfig.canonicalName}`);
    console.log(`   Aliases: ${newConfig.aliases.length}, Vector: ${intentVector ? 'Yes' : 'No'}`);
    console.log(`   Archetypes: ${analysis.recommendedStacks?.length || 0}`);
    console.log(`   Constraints: ${analysis.constraints?.length || 0} validation rules`);

    // Return configuration
    res.json({
      success: true,
      data: {
        correctedName: analysis.canonicalName,
        description: analysis.description || '',
        fundamentals: analysis.fundamentals,
        domains: analysis.domains,
        dependencies: newConfig.dependencies, // Send both legacy and constraints to frontend
        recommendedStacks: analysis.recommendedStacks || [], // NEW: Multiple career archetypes
        defaultStack: analysis.defaultStack || [],
        meta: analysis.meta || {},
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
