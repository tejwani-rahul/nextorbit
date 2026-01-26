const crypto = require('crypto');
const CareerRoadmap = require('../../models/CareerRoadmap');
const { callRoadmapLLM, parseJSONResponse } = require('../../services/roadmapLLMService');

/**
 * Roadmap Blueprint Controller
 * Handles roadmap generation, hashing, and blueprint caching
 * 
 * Responsibility: "What does learning this stack look like?"
 * Models: CareerRoadmap (blueprints only)
 * Features: Hashing, LLM roadmap generation, fallback templates
 */

/**
 * GENERATE HASH - Stable & Deterministic
 * Creates a unique fingerprint for a specific roadmap configuration
 * Uses alphabetical ordering for cache stability
 * 
 * Guarantees: { frontend: ["React"], backend: ["Node"] } 
 *          === { backend: ["Node"], frontend: ["React"] }
 */
const generateRoadmapHash = (careerName, selectedTools) => {
  // 1. Normalize Career Name
  const normalizedCareer = careerName.toLowerCase().trim();

  // 2. Normalize Tools Object
  const normalizedTools = {};

  // Get keys (e.g., 'frontend', 'backend'), SORT them alphabetically
  const sortedCategories = Object.keys(selectedTools).sort();

  sortedCategories.forEach(category => {
    const tools = selectedTools[category];
    
    // Only include categories that actually have tools selected
    if (Array.isArray(tools) && tools.length > 0) {
      // Sort the tool names alphabetically (Docker, Jenkins, Kubernetes)
      // Normalize them to lowercase to avoid "React" vs "react" mismatch
      normalizedTools[category] = tools
        .map(t => t.toLowerCase().trim())
        .sort();
    }
  });

  // 3. Create the Payload String
  // JSON.stringify on a sorted object ensures consistency
  const payload = JSON.stringify({
    career: normalizedCareer,
    tools: normalizedTools
  });

  // 4. Hash it
  return crypto.createHash('sha256').update(payload).digest('hex');
};

/**
 * Create fallback roadmap when LLM fails
 * Supports dynamic fundamentals with topic IDs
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
          name: `${tool} Basics`,
          description: `Learn ${tool} fundamentals`,
          prerequisites: i === 0 ? ['fundamentals-1'] : [`${domainId}-${i}`],
          estimatedHours: 30
        }))
      });
    }
  });

  const totalHours = domains.reduce((sum, d) => 
    sum + d.topics.reduce((topicSum, t) => topicSum + t.estimatedHours, 0), 0
  );

  return {
    career: careerName,
    domains,
    totalEstimatedHours: totalHours
  };
}

/**
 * POST /api/roadmap/blueprint
 * Generate or fetch a roadmap blueprint (no user enrollment)
 */
exports.createBlueprint = async (req, res) => {
  try {
    const { careerName, selectedTools, fundamentals } = req.body;

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    if (!selectedTools || typeof selectedTools !== 'object') {
      return res.status(400).json({ error: 'Selected tools are required' });
    }

    // 1. Generate Fingerprint
    const requestHash = generateRoadmapHash(careerName, selectedTools);

    // 2. Check if blueprint exists
    let blueprint = await CareerRoadmap.findOne({ requestHash });
    
    if (!blueprint) {
      // --- BLUEPRINT CREATION ---
      console.log(`🔨 [Blueprint] Generating for ${careerName}...`);
      console.log(`   Hash: ${requestHash.substring(0, 8)}...`);

      // Build selected tools description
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
      "topics": [...]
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
        console.warn('⚠️ [Blueprint] LLM failed, using template:', llmError.message);
        roadmapData = createFallbackRoadmap(careerName, selectedTools, fundamentals);
      }

      // Save the blueprint
      blueprint = await CareerRoadmap.create({
        requestHash,
        careerName: careerName.trim(),
        selectedTools,
        roadmapData,
        generatedByUserId: req.clerkUser?.id,
        usageCount: 1
      });

      console.log(`💾 [Blueprint] Created: ${blueprint.careerName}`);

      return res.json({
        success: true,
        blueprint: {
          hash: requestHash,
          careerName: blueprint.careerName,
          selectedTools: blueprint.selectedTools,
          roadmapData: blueprint.roadmapData,
          isNew: true
        }
      });

    } else {
      // --- CACHE HIT ---
      console.log(`⚡ [Blueprint Cache Hit] ${blueprint.careerName} (used ${blueprint.usageCount} times)`);
      
      // Increment usage counter
      await CareerRoadmap.updateOne(
        { requestHash }, 
        { $inc: { usageCount: 1 } }
      );

      return res.json({
        success: true,
        blueprint: {
          hash: requestHash,
          careerName: blueprint.careerName,
          selectedTools: blueprint.selectedTools,
          roadmapData: blueprint.roadmapData,
          isNew: false,
          usageCount: blueprint.usageCount + 1
        }
      });
    }

  } catch (error) {
    console.error('❌ [Blueprint] Error:', error);
    res.status(500).json({ 
      error: 'Failed to create blueprint',
      details: error.message 
    });
  }
};

/**
 * GET /api/roadmap/blueprint/:hash
 * Get blueprint by hash
 */
exports.getBlueprintByHash = async (req, res) => {
  try {
    const { hash } = req.params;

    const blueprint = await CareerRoadmap.findOne({ requestHash: hash });

    if (!blueprint) {
      return res.status(404).json({ error: 'Blueprint not found' });
    }

    res.json({
      success: true,
      blueprint: {
        hash: blueprint.requestHash,
        careerName: blueprint.careerName,
        selectedTools: blueprint.selectedTools,
        roadmapData: blueprint.roadmapData,
        usageCount: blueprint.usageCount,
        createdAt: blueprint.createdAt
      }
    });

  } catch (error) {
    console.error('❌ [Get Blueprint] Error:', error);
    res.status(500).json({ 
      error: 'Failed to get blueprint',
      details: error.message 
    });
  }
};

module.exports = {
  createBlueprint: exports.createBlueprint,
  getBlueprintByHash: exports.getBlueprintByHash,
  generateRoadmapHash
};
