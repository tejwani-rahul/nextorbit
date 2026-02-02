const crypto = require('crypto');
const CareerRoadmap = require('../../models/CareerRoadmap');
const RawLLMResponse = require('../../models/RawLLMResponse');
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
 * Normalize LLM response (syllabus format) to frontend schema
 * FIX APPLIED: Preserves 'units' array instead of flattening into description
 */
/**
 * REFACTORED NORMALIZATION - 4-Level Hierarchy Fit
 * * PROBLEM: 
 * Input has 4 Levels: Category -> Tool -> Module -> Unit
 * DB Schema has 3 Levels: Domain -> Topic -> Unit
 * * SOLUTION: Map "Tool" to "Domain".
 * Level 1 (Domain): Tool (e.g. "Backend: Node.js")
 * Level 2 (Topic):  Module (e.g. "Async Programming")
 * Level 3 (Unit):   Unit (e.g. "Callbacks")
 */
function normalizeRoadmapData(llmData, careerName, selectedTools, fundamentals = []) {
  // 1. Setup Core Fundamentals (Locked Phase 1)
  const coreFundamentals = fundamentals && fundamentals.length > 0
    ? fundamentals
    : ['Programming Basics', 'Problem Solving', 'Version Control'];

  const domains = [
    {
      id: 'fundamentals',
      name: 'Core Fundamentals',
      // Fundamentals don't belong to a specific tool/category, but you can label them
      category: 'Prerequisites', 
      tool: 'General',
      locked: true,
      topics: coreFundamentals.map((name, i) => ({
        id: `fundamentals-${i + 1}`,
        name,
        description: `Master ${name.toLowerCase()} skills`,
        prerequisites: i === 0 ? [] : [`fundamentals-${i}`],
        estimatedHours: 40,
        units: [
          { title: `${name} Key Concepts`, type: 'concept' },
          { title: `${name} Practice`, type: 'practice' }
        ]
      }))
    }
  ];

  let domainGlobalIndex = 1;

  // 2. Iterate over USER Categories (e.g., "Backend", "Frontend")
  Object.entries(selectedTools).forEach(([categoryName, toolsArray]) => {
    if (!toolsArray || toolsArray.length === 0) return;

    const categorySlug = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    // 3. Iterate over Tools (e.g., "Node.js", "Java")
    toolsArray.forEach(toolName => {
      
      const toolData = llmData.syllabus?.find(s => 
        s.tool?.toLowerCase().trim() === toolName.toLowerCase().trim()
      );

      if (toolData && Array.isArray(toolData.modules)) {
        const toolTopics = [];
        const toolSlug = toolData.tool.toLowerCase().replace(/[^a-z0-9]+/g, '-'); // Create slug for tool
        let topicIndex = 1;

        // 4. Map Modules to Topics
        toolData.modules.forEach(module => {
          let aggregatedUnits = [];
          const subTopicNames = [];

          if (Array.isArray(module.topics)) {
            module.topics.forEach(t => {
              subTopicNames.push(t.topicTitle);
              
              if (Array.isArray(t.units)) {
                const labeledUnits = t.units.map(u => ({
                  ...u,
                  title: `${t.topicTitle}: ${u.title}`
                }));
                aggregatedUnits = [...aggregatedUnits, ...labeledUnits];
              }
            });
          }

          const summaryDesc = subTopicNames.length > 0
            ? `Includes: ${subTopicNames.slice(0, 3).join(', ')}...`
            : `Master ${module.moduleTitle}`;

          toolTopics.push({
            id: `${categorySlug}-${toolSlug}-topic-${topicIndex}`,
            name: module.moduleTitle,
            description: summaryDesc,
            prerequisites: topicIndex === 1 ? [] : [`${categorySlug}-${toolSlug}-topic-${topicIndex - 1}`],
            estimatedHours: Math.max(8, aggregatedUnits.length * 1.5),
            units: aggregatedUnits.map((u, uIdx) => ({
              id: `${categorySlug}-${toolSlug}-unit-${uIdx}`,
              title: u.title,
              type: u.type || 'concept',
              completed: false
            }))
          });

          topicIndex++;
        });

        // 5. Push the Tool as its own Domain
        if (toolTopics.length > 0) {
          domains.push({
            id: `${categorySlug}-${toolSlug}`,
            
            // ✅ UPDATED: Explicit Metadata for Frontend Grouping
            category: categoryName, 
            tool: toolData.tool,
            
            // Keeps the display name combined (optional, you can just use toolData.tool now)
            // Was: `${categoryName}: ${toolData.tool}`
            name: toolData.tool,
            
            locked: false,
            topics: toolTopics
          });
          domainGlobalIndex++;
        }
      }
    });
  });

  const totalEstimatedHours = domains.reduce((sum, d) =>
    sum + d.topics.reduce((tSum, t) => tSum + (t.estimatedHours || 0), 0), 0
  );

  return {
    career: careerName,
    domains,
    totalEstimatedHours
  };
}

exports.createBlueprint = async (req, res) => {
  try {
    const { careerName, selectedTools, fundamentals } = req.body;

    if (!careerName || !careerName.trim()) return res.status(400).json({ error: 'Career name is required' });
    if (!selectedTools || typeof selectedTools !== 'object') return res.status(400).json({ error: 'Selected tools are required' });

    const requestHash = generateRoadmapHash(careerName, selectedTools);
    let blueprint = await CareerRoadmap.findOne({ requestHash });
    
    if (!blueprint) {
      console.log(`🔨 [Blueprint] Generating for ${careerName}...`);
      
      const toolContext = Object.entries(selectedTools)
        .map(([category, tools]) => `CATEGORY "${category}": ${tools.join(', ')}`)
        .join('\n');

      const prompt = `
        Act as a Principal Curriculum Architect. 
        Create a rigorous, unit-level learning path for: "${careerName}".
        
        The user has selected the following technology stack:
        ${toolContext}

        OBJECTIVE:
        Generate a "Deep Tree" syllabus.
        Structure: Category -> Tool -> Broad Modules -> Specific Topics -> Atomic Units.

        OUTPUT RULES:
        1. "syllabus" must be an array of TOOL objects.
        2. EACH tool object must have a "category" field matching the context (e.g. "Programming Languages", "Deep Learning").
        3. EACH tool object must have a "tool" field matching the name exactly.

        HIERARCHY RULES (STRICT):
        1. Level 1: "Modules" (The Container) 
           - Must be BROAD competency areas.
           - BAD Examples: "useState", "Flexbox", "Dockerfile".
           - GOOD Examples: "React Hooks", "CSS Layout Systems", "Containerization Basics".
           
        2. Level 2: "Topics" (The Concept)
           - Specific features or methods within the Module.
           - Examples: "useState Hook", "Grid vs Flex", "FROM Instruction".

        3. Level 3: "Units" (The Actionable Step)
           - The atomic, learnable item.
           - Examples: "State Initialization Syntax", "Justify-Content Property", "Base Image Selection".

        DEPTH ENFORCEMENT:
        - If a tool is complex (like React, Node, Python), provide at least 4 Modules.
        - Each Module must contain at least 2 Topics.
        - Each Topic must contain at least 2 Units.

        OUTPUT FORMAT (Strict JSON):
        {
          "career": "${careerName}",
          "syllabus": [
            {
              "category": "Deep Learning",
              "tool": "PyTorch",
              "modules": [
                {
                  "moduleTitle": "Module Name (e.g. Core Concepts, Training & Optimization, React Hooks, Data Structures & Algorithms )",
                  "topics": [
                    {
                      "topicTitle": "Topic Name (e.g. useState, Loss Functions and Optimizers, linked lists )",
                      "units": [
                        { "title": "Unit Name", "type": "concept" }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        }
      `;

      const systemPrompt = `You are a Recursive Curriculum Engine. Output ONLY valid JSON. Drill down to the "Unit" level.`;
      
      let roadmapData;
      try {
        const llmResponse = await callRoadmapLLM(prompt, { 
          systemPrompt, 
          model: process.env.CareerRoadmap_MODEL || 'openrouter/free',
          temperature: 0.5, 
          maxTokens: 20000 
        });

          // Store raw LLM response for auditing
        try {
          await RawLLMResponse.create({
            responseText: llmResponse,
            careerName: careerName.trim(),
            requestHash,
            model: process.env.OPENROUTER_MODEL || null
          });
        } catch (storeError) {
          console.warn('⚠️ [Blueprint] Failed to store raw LLM response:', storeError.message);
        }

        const parsedResponse = parseJSONResponse(llmResponse);

        if (!parsedResponse.syllabus && !parsedResponse.domains) {
          console.error('❌ Structure Mismatch. Received keys:', Object.keys(parsedResponse));
          throw new Error('Invalid roadmap structure: Missing "syllabus" or "domains" array');
        }

        roadmapData = normalizeRoadmapData(parsedResponse, careerName, selectedTools, fundamentals);

        if (!roadmapData.domains || !Array.isArray(roadmapData.domains)) {
          throw new Error('Normalization failed: Invalid roadmap structure');
        }

      } catch (llmError) {
        console.error('❌ [Blueprint] Blueprint generation failed:', llmError.message);
        return res.status(500).json({ 
          error: 'Failed to generate roadmap',
          details: llmError.message,
          message: 'Could not create your career roadmap. Please try again with different selections.'
        });
      }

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
      console.log(`⚡ [Blueprint Cache Hit] ${blueprint.careerName}`);
      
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
    res.status(500).json({ error: 'Failed to get blueprint', details: error.message });
  }
};

module.exports = {
  createBlueprint: exports.createBlueprint,
  getBlueprintByHash: exports.getBlueprintByHash,
  generateRoadmapHash
};
