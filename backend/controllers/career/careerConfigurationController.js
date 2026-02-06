  const CareerRoadmapConfiguration = require('../../models/CareerRoadmapConfiguration');
const { callRoadmapLLM, parseJSONResponse } = require('../../services/roadmapLLMService');
const { generateSearchTags } = require('../../utils/stringSimilarity');
const { semanticCareerSearch, getCareerByName } = require('../../services/semanticSearchService');
const { generateEmbedding } = require('../../utils/embeddingService');
const { getCareerTrends } = require('../../services/TrendScoutService');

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
  // --- STEP 1: DEPLOY THE SCOUT ---
  // Fetch live data about 2026 trends before prompting the LLM
  console.log(`🔭 [Scout] Researching current trends for "${careerName}"...`);
  const liveTrends = await getCareerTrends(careerName);
  // --------------------------------


   const prompt = `
Act as a Principal Career Architect and Tech Lead operating in 2026.
Analyze the career path: "${careerName}".

IMPORTANT: If the career name has spelling errors, correct them (e.g., "Data Sciecne" -> "Data Science").
---------------------------------------------------------
    REAL-TIME MARKET INTELLIGENCE (USE THIS TO UPDATE YOUR KNOWLEDGE):
    ${liveTrends}
---------------------------------------------------------


### **CONTEXT & STANDARDS (2026 Edition)**
- **Era:** The age of AI Agents, Edge Computing, and Platform Engineering.
- **Philosophy:** "Production-Grade over Tutorial-Grade."
- **Trend Focus:** Generative AI (LLMs/RAG), Vector Search, Rust/Go for tooling, Python for AI, consolidated Data Platforms.

### **OBJECTIVE**
Generate a "Skill Tree Configuration" JSON that allows a user to build a career path that is **employable, modern, and coherent**.
Avoid "Zombie Tech" (tools that are widely abandoned, e.g., Hadoop, Jenkins, Theano) unless the career explicitly targets legacy systems.

### **INSTRUCTIONS**

#### **1. DOMAINS (The Ecosystem)**
Identify 6-9 distinct technical or functional domains for this career.
- **MANDATORY for Tech Roles:** You MUST include a domain for **"Generative AI & LLMs"** and **"Observability/Monitoring"** if applicable.
- **Selection Rule:** Provide 4-8 industry-standard options per domain.
- **Diversity:** Include both the "Market Leader" (e.g., React) and the "High-Performance Alternative" (e.g., Svelte/Solid).

#### **2. ARCHETYPES (The Curated Paths)**
Define 3 distinct "Persona Stacks" that represent real-world job descriptions.
- **Archetype 1: The Modern Standard (Velocity focus)**
  - Use the most popular, high-productivity tools (e.g., Python + FastAPI + Docker).
- **Archetype 2: The Enterprise Scale (Reliability focus)**
  - Use tools for massive scale and compliance.
  - *CRITICAL RULE:* Distinguish between "Development" and "Infrastructure".
  - *Example:* Do NOT suggest "Java for Machine Learning Training." Instead, suggest "Python (Training) + Go/C++ (Serving) + Kubernetes".
- **Archetype 3: The Specialist/Avant-Garde (Performance/Research focus)**
  - Use bleeding-edge or niche high-performance tools (e.g., Rust, Jax, Mojo, Zig).

#### **3. LOGIC ENGINE (The Guardrails)**
Define strictly logical relationships to prevent broken stacks.
- **exclusive_group:** Enforce choices where only one is needed (e.g., "Choose one Cloud Provider").
- **requires_tool:** Enforce dependencies (e.g., "Next.js" requires "React").
- **incompatible_pair:** Ban architectural mismatches.
  - *Example:* "R Language" cannot pair with "Spring Boot".
  - *Example:* "SQLite" cannot pair with "Kubernetes" (Production mismatch).

---

### **OUTPUT JSON FORMAT**
Return **only** the raw JSON object. Do not wrap in markdown blocks.

{
  "canonicalName": "Corrected Title Case Name",
  "description": "A concise, high-value definition of the role's value proposition.",
  "fundamentals": ["Hard Skill A", "Hard Skill B", "Hard Skill C"],
  "domains": {
     "Core Languages": ["Tool A", "Tool B"],
     "GenAI Ecosystem": ["Tool C", "Tool D"],
     "Databases": ["Tool E", "Tool F"]
  },
  "recommendedStacks": [
     {
        "name": "Name of Archetype",
        "description": "Who this is for and why.",
        "tools": ["Tool A", "Tool C", "Tool E"]
     }
  ],
  "constraints": [
    {
       "type": "exclusive_group",
       "target_domain": "Domain Name",
       "message": "User instructions."
    },
    {
       "type": "incompatible_pair",
       "trigger_tool": "Tool A",
       "incompatible_tool": "Tool Z",
       "reason": "Technical explanation of why these don't mix."
    }
  ],
  "dependencies": {
     "FrameworkName": ["LanguageName"]
  },
  "meta": {
     "complexity": "High/Medium/Low",
     "popularity": "Trending/Stable/Niche",
     "salary_tier": "High/Average/Variable"
  },
  "reasoning": "Brief explanation of why these domains and stacks were chosen for 2026."
}
`;

const systemPrompt = 'You are a JSON-only API. Output strict JSON. No Markdown, no explanations outside JSON.';
    const llmResponse = await callRoadmapLLM(prompt, { 
      systemPrompt,
      model: process.env.CareerConfig_MODEL || 'openrouter/free',
      temperature: 0.3,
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
