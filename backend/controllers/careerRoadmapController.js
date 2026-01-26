const crypto = require('crypto');
const CareerRoadmap = require('../models/CareerRoadmap');
const CareerRoadmapEnrollment = require('../models/CareerRoadmapEnrollment');
const CareerRoadmapConfiguration = require('../models/CareerRoadmapConfiguration');
const { callRoadmapLLM, parseJSONResponse } = require('../services/roadmapLLMService');
const { generateSearchTags } = require('../utils/stringSimilarity');
const { semanticCareerSearch, getCareerByName } = require('../services/semanticSearchService');
const { generateEmbedding } = require('../utils/embeddingService');

/**
 * Career Roadmap Controller
 * Handles roadmap generation with LLM - Dynamic fundamentals, dependencies, and TWO-TIER caching
 * 
 * Tier 1: CareerRoadmapConfiguration - Caches analyzed career structures (fundamentals, domains)
 * Tier 2: CareerRoadmap - Caches generated roadmaps per career + tool combination
 */

// Helper to normalize strings for consistent hashing
const normalize = (str) => str.toLowerCase().trim();

/**
 * GENERATE HASH
 * Creates a unique fingerprint for a specific roadmap configuration
 */
const generateRoadmapHash = (careerName, selectedTools) => {
  // Sort keys and values to ensure consistent hashing
  const sortedTools = {};
  Object.keys(selectedTools).sort().forEach(key => {
    if (selectedTools[key] && selectedTools[key].length > 0) {
      sortedTools[key] = [...selectedTools[key]].sort();
    }
  });

  const fingerprint = JSON.stringify({
    career: normalize(careerName),
    tools: sortedTools
  });

  return crypto.createHash('sha256').update(fingerprint).digest('hex');
};

/**
 * POST /api/roadmap/analyze
 * Analyze career with SEMANTIC SEARCH (3-Layer Matching)
 * 
 * NEW: Uses MongoDB Atlas Vector Search for true semantic understanding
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
    const { careerName, acceptSuggestion, selectedCareer } = req.body;

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    console.log(`🔍 [Analyze] Received request for: "${careerName}"`);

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

    // CASE D: NO MATCH (Generate new with LLM)
    console.log(`🤖 [No Match] Generating new career with LLM: "${careerName}"`);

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
      temperature: 0.2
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
    console.error('❌ [Roadmap] Analyze error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze career structure',
      details: error.message 
    });
  }
};

/**
 * POST /api/roadmap/generate
 * Generate/Fetch Blueprint + Enroll User (Blueprint vs. Instance Pattern)
 * 
 * Flow:
 * 1. Generate hash from career + tools
 * 2. Find or Create shared blueprint (CareerRoadmap)
 * 3. Enroll user (create CareerRoadmapEnrollment linking to blueprint)
 * 4. Return combined data: user progress + blueprint content
 */
exports.generateRoadmap = async (req, res) => {
  try {
    const { careerName, selectedTools, fundamentals } = req.body;
    const userId = req.clerkUser?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    if (!selectedTools || typeof selectedTools !== 'object') {
      return res.status(400).json({ error: 'Selected tools are required' });
    }

    // 1. Generate Fingerprint
    const requestHash = generateRoadmapHash(careerName, selectedTools);

    // 2. BLUEPRINT: Check if this roadmap exists (shared resource)
    let blueprint = await CareerRoadmap.findOne({ requestHash });
    
    if (!blueprint) {
      // --- BLUEPRINT CREATION (The "Heavy" Lift) ---
      console.log(`🔨 [New Stack] Generating blueprint for ${careerName}...`);
      console.log(`   Hash: ${requestHash.substring(0, 8)}...`);
      console.log(`   Tools:`, selectedTools);

      // Build selected tools description dynamically
      const toolsDesc = Object.entries(selectedTools)
        .filter(([_, tools]) => tools && tools.length > 0)
        .map(([domain, tools]) => `${domain}: ${tools.join(', ')}`)
        .join('\n');

      // Build fundamentals list
      const fundamentalsList = fundamentals && fundamentals.length > 0
        ? fundamentals.map((f, i) => `${i + 1}. ${f}`).join('\n')
        : '1. Programming Basics\n2. Problem Solving\n3. Version Control';

      const prompt = `Create a comprehensive learning roadmap for: "${careerName}"

CORE FUNDAMENTALS (must be included first):
${fundamentalsList}

SELECTED TECHNOLOGIES:
${toolsDesc}

Generate a structured roadmap with domains and topics. Each domain should have:
- id: unique identifier (lowercase with hyphens)
- name: display name
- locked: true only for fundamentals domain
- topics: array of learning topics with:
  - id: unique identifier for topic (e.g., "fundamentals-1", "python-basics")
  - name: topic name
  - description: brief description (1 sentence)
  - prerequisites: array of topic IDs that must be learned first
  - estimatedHours: estimated learning time

Return ONLY a JSON object in this exact format:
{
  "career": "${careerName}",
  "domains": [
    {
      "id": "fundamentals",
      "name": "Core Fundamentals",
      "locked": true,
      "topics": [
        {
          "id": "fundamentals-1",
          "name": "Programming Basics",
          "description": "Learn fundamental programming concepts",
          "prerequisites": [],
          "estimatedHours": 40
        }
      ]
    },
    {
      "id": "domain-name",
      "name": "Domain Name",
      "locked": false,
      "topics": [...]
    }
  ],
  "totalEstimatedHours": 500
}

Create 4-6 domains total. Ensure prerequisites reference actual topic IDs.`;

      const systemPrompt = 'You are a curriculum architect. Create detailed, logical learning paths. Respond ONLY with valid JSON. No markdown, no extra text.';

      let roadmapData;
      try {
        const llmResponse = await callRoadmapLLM(prompt, { systemPrompt, temperature: 0.7, maxTokens: 4000 });
        roadmapData = parseJSONResponse(llmResponse);

        // Validate structure
        if (!roadmapData.domains || !Array.isArray(roadmapData.domains)) {
          throw new Error('Invalid roadmap structure');
        }

      } catch (llmError) {
        console.warn('⚠️ [Roadmap] LLM failed, using template:', llmError.message);
        roadmapData = createFallbackRoadmap(careerName, selectedTools, fundamentals);
      }

      // Save the Shared Blueprint
      blueprint = await CareerRoadmap.create({
        requestHash,
        careerName: careerName.trim(),
        selectedTools,
        roadmapData,
        generatedByUserId: userId,
        usageCount: 1
      });

      console.log(`💾 [Blueprint] Created: ${blueprint.careerName} (${requestHash.substring(0, 8)})`);
    } else {
      // --- CACHE HIT ---
      console.log(`⚡ [Blueprint Cache Hit] ${blueprint.careerName} (used ${blueprint.usageCount} times)`);
      
      // Increment usage counter
      await CareerRoadmap.updateOne(
        { requestHash }, 
        { $inc: { usageCount: 1 } }
      );
    }

    // 3. ENROLLMENT: Link User to Blueprint
    let enrollment = await CareerRoadmapEnrollment.findOne({ userId, roadmapHash: requestHash });

    if (!enrollment) {
      enrollment = await CareerRoadmapEnrollment.create({
        userId,
        roadmapHash: requestHash,
        careerName: blueprint.careerName,
        status: 'active',
        progress: 0,
        completedTopicIds: []
      });
      
      console.log(`📝 [Enrollment] User ${userId.substring(0, 8)}... enrolled in ${blueprint.careerName}`);
    } else {
      console.log(`✅ [Already Enrolled] User ${userId.substring(0, 8)}... - Progress: ${enrollment.progress}%`);
    }

    // 4. Return Combined Data
    res.json({
      success: true,
      data: {
        enrollmentId: enrollment._id,
        status: enrollment.status,
        progress: enrollment.progress,
        completedTopics: enrollment.completedTopicIds,
        startedAt: enrollment.startedAt,
        lastAccessedAt: enrollment.lastAccessedAt,
        roadmap: blueprint.roadmapData, // The actual content
        isNewBlueprint: !blueprint.usageCount || blueprint.usageCount === 1
      }
    });

  } catch (error) {
    console.error('❌ [Roadmap] Generate error:', error);
    res.status(500).json({ 
      error: 'Failed to generate roadmap',
      details: error.message 
    });
  }
};

/**
 * GET /api/roadmap/user
 * Get user's most recent enrollment with roadmap content
 */
exports.getUserRoadmap = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    console.log('User ID:', userId);
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Find most recent active enrollment
    const enrollment = await CareerRoadmapEnrollment.findOne({ 
      userId,
      status: 'active'
    })
      .sort({ lastAccessedAt: -1 })
      .limit(1);

    if (!enrollment) {
      return res.json({ success: true, roadmap: null });
    }

    // Fetch the blueprint
    const blueprint = await CareerRoadmap.findOne({ 
      requestHash: enrollment.roadmapHash 
    });

    if (!blueprint) {
      console.error(`❌ Blueprint not found for hash: ${enrollment.roadmapHash}`);
      return res.status(404).json({ error: 'Roadmap blueprint not found' });
    }

    res.json({
      success: true,
      roadmap: {
        enrollmentId: enrollment._id,
        careerName: enrollment.careerName,
        status: enrollment.status,
        progress: enrollment.progress,
        completedTopics: enrollment.completedTopicIds,
        roadmapData: blueprint.roadmapData,
        selectedTools: blueprint.selectedTools,
        startedAt: enrollment.startedAt,
        lastAccessedAt: enrollment.lastAccessedAt
      }
    });

  } catch (error) {
    console.error('❌ [Roadmap] Get error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch roadmap',
      details: error.message 
    });
  }
};

/**
 * GET /api/roadmap/user/all
 * Get all enrollments for the user with blueprint data
 */
exports.getAllUserRoadmaps = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Get all enrollments
    const enrollments = await CareerRoadmapEnrollment.find({ userId })
      .sort({ lastAccessedAt: -1 })
      .select('roadmapHash careerName status progress completedTopicIds startedAt lastAccessedAt completedAt');

    // Fetch blueprints for each enrollment
    const roadmaps = await Promise.all(
      enrollments.map(async (enrollment) => {
        const blueprint = await CareerRoadmap.findOne({ 
          requestHash: enrollment.roadmapHash 
        }).select('selectedTools roadmapData usageCount');

        if (!blueprint) {
          console.warn(`⚠️ Blueprint missing for enrollment ${enrollment._id}`);
          return null;
        }

        return {
          enrollmentId: enrollment._id,
          careerName: enrollment.careerName,
          selectedTools: blueprint.selectedTools,
          roadmapData: blueprint.roadmapData,
          status: enrollment.status,
          progress: enrollment.progress,
          completedTopics: enrollment.completedTopicIds,
          startedAt: enrollment.startedAt,
          lastAccessedAt: enrollment.lastAccessedAt,
          completedAt: enrollment.completedAt,
          usedBy: blueprint.usageCount // Show popularity
        };
      })
    );

    // Filter out null entries (missing blueprints)
    const validRoadmaps = roadmaps.filter(r => r !== null);

    res.json({
      success: true,
      roadmaps: validRoadmaps
    });

  } catch (error) {
    console.error('❌ [Roadmap] Get all error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch roadmaps',
      details: error.message 
    });
  }
};

/**
 * DELETE /api/roadmap/:id
 * Delete a user's enrollment (not the blueprint)
 */
exports.deleteRoadmap = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    const { id } = req.params; // This is enrollmentId

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Find the enrollment
    const enrollment = await CareerRoadmapEnrollment.findOne({ _id: id, userId });

    if (!enrollment) {
      return res.status(404).json({ error: 'Enrollment not found' });
    }

    // Delete the enrollment (blueprint remains for other users)
    await CareerRoadmapEnrollment.deleteOne({ _id: id, userId });
    console.log(`🗑️ [Enrollment] Deleted enrollment ${id} for user ${userId.substring(0, 8)}`);

    res.json({
      success: true,
      message: 'Enrollment deleted successfully'
    });

  } catch (error) {
    console.error('❌ [Roadmap] Delete error:', error);
    res.status(500).json({ 
      error: 'Failed to delete enrollment',
      details: error.message 
    });
  }
};

/**
 * Create fallback roadmap when LLM fails
 * Now supports dynamic fundamentals with topic IDs
 */
function createFallbackRoadmap(careerName, selectedTools, fundamentals = []) {
  // Use provided fundamentals or defaults
  const coreFundamentals = fundamentals && fundamentals.length > 0
    ? fundamentals
    : ['Programming Basics', 'Problem Solving', 'Version Control'];

  const domains = [
    {
      id: 'fundamentals',
      name: 'Core Fundamentals',
      locked: true,
      topics: coreFundamentals.map((name, i) => ({
        id: `fundamentals-${i + 1}`,
        name,
        description: `Master ${name.toLowerCase()} skills`,
        prerequisites: i === 0 ? [] : [`fundamentals-${i}`],
        estimatedHours: 40
      }))
    }
  ];

  // Dynamically add domains based on selectedTools keys
  Object.entries(selectedTools).forEach(([domainKey, tools]) => {
    if (tools && tools.length > 0) {
      const domainId = domainKey.toLowerCase().replace(/\s+/g, '-');
      domains.push({
        id: domainId,
        name: domainKey.charAt(0).toUpperCase() + domainKey.slice(1),
        locked: false,
        topics: tools.map((tool, i) => ({
          id: `${domainId}-${i + 1}`,
          name: tool,
          description: `Learn ${tool} for ${domainKey} development`,
          prerequisites: coreFundamentals.length > 0 ? ['fundamentals-1'] : [],
          estimatedHours: 60
        }))
      });
    }
  });

  const totalHours = domains.reduce((sum, domain) => 
    sum + domain.topics.reduce((s, t) => s + t.estimatedHours, 0), 0
  );

  return {
    career: careerName,
    domains,
    totalEstimatedHours: totalHours
  };
}
