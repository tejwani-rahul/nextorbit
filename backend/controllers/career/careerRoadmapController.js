const crypto = require('crypto');
const CareerRoadmap = require('../../models/CareerRoadmap');
const RawLLMResponse = require('../../models/RawLLMResponse');
const { callRoadmapLLM, parseJSONResponse } = require('../../services/roadmapLLMService');
const MultiLLMRoadmapGenerator = require('../../services/roadmaps/MultiLLMRoadmapGenerator');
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
 * REFACTORED NORMALIZATION - Granular Topic Preservation
 * 
 * PROBLEM: 
 * Input has 4 Levels: Category -> Tool -> Module -> Topic -> Unit
 * Old code was flattening Module->Topic into one DB "Topic" with 30-40 mixed units.
 * 
 * SOLUTION: 
 * Create a DB "Topic" for EVERY LLM "Topic" (not every "Module").
 * 
 * Level 1 (Domain): Tool (e.g. "React")
 * Level 2 (Topic):  LLM Topic (e.g. "Virtual DOM Diffing") - NOT Module!
 * Level 3 (Unit):   Unit (e.g. "Understanding reconciliation")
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

  // 2. Iterate over USER Categories (e.g., "Backend", "Frontend")
  Object.entries(selectedTools).forEach(([categoryName, toolsArray]) => {
    if (!toolsArray || toolsArray.length === 0) return;

    const categorySlug = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    // 3. Iterate over Tools (e.g., "Node.js", "React")
    toolsArray.forEach(toolName => {
      
      // Find the tool in the LLM response
      const toolData = llmData.syllabus?.find(s => 
        s.tool?.toLowerCase().trim() === toolName.toLowerCase().trim()
      );

      if (toolData && Array.isArray(toolData.modules)) {
        const toolTopics = []; // These will become the DB "Topics"
        const toolSlug = toolData.tool.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        let topicGlobalIndex = 1;

        // --- CRITICAL FIX: Granular Topic Preservation ---
        
        // 4. Iterate Modules (The "Container" Level - used for context only)
        toolData.modules.forEach(module => {
          
          if (Array.isArray(module.topics)) {
            // 5. Iterate Topics (The "Concept" Level)
            // Create a DB 'Topic' for EVERY LLM 'Topic' here
            module.topics.forEach((subTopic) => {
              
              const units = Array.isArray(subTopic.units) ? subTopic.units : [];
              
              // Create a descriptive ID
              const topicId = `${categorySlug}-${toolSlug}-topic-${topicGlobalIndex}`;
              
              // Determine previous topic ID for linear prerequisite chaining
              const prevTopicId = topicGlobalIndex === 1 
                ? null 
                : `${categorySlug}-${toolSlug}-topic-${topicGlobalIndex - 1}`;

              toolTopics.push({
                id: topicId,
                
                // Use the granular Topic Title (e.g., "Virtual DOM Diffing") 
                // instead of the broad Module Title (e.g., "Internals")
                name: subTopic.topicTitle || subTopic.title || `Topic ${topicGlobalIndex}`,
                moduleTitle: module.moduleTitle,
                
                // Include the Module name in the description for context
                description: `Module: ${module.moduleTitle} • ${units.length} learning units`,
                
                prerequisites: prevTopicId ? [prevTopicId] : [],
                
                // Estimate hours based on unit count (e.g., 45 mins per unit)
                estimatedHours: Math.max(2, Math.ceil(units.length * 0.75)),
                
                units: units.map((u, uIdx) => ({
                  id: `${topicId}-unit-${uIdx}`,
                  title: u.title,
                  type: u.type || 'concept',
                  completed: false
                }))
              });

              topicGlobalIndex++;
            });
          }
        });
        // --- END CRITICAL FIX ---

        // 6. Push the Domain (The Tool) containing the granular topics
        if (toolTopics.length > 0) {
          domains.push({
            id: `${categorySlug}-${toolSlug}`,
            category: categoryName, 
            tool: toolData.tool,
            name: toolData.tool,
            locked: false,
            topics: toolTopics
          });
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
      console.log(`🔨 [Blueprint] Generating for ${careerName} using Multi-LLM Engine...`);
      
      let roadmapData;
      let rawResponseLog = ""; // To store combined logs for DB

      try {
        // --- REPLACED: Single Prompt Logic with Multi-LLM Class ---
        
        // Extract dependencies and fundamentals from career config (if available)
        const dependencies = req.body.dependencies || {};
        const careerFundamentals = req.body.fundamentals || fundamentals || [];
        
        const generator = new MultiLLMRoadmapGenerator(
          careerName, 
          selectedTools,
          dependencies,    // DEPENDENCY RESOLUTION
          careerFundamentals // FUNDAMENTALS VIRTUALIZATION
        );
        
        // This runs the Architect -> Builder loop
        const generatedSyllabus = await generator.generate(); 
        
        // Validate structure
        if (!generatedSyllabus.syllabus || !Array.isArray(generatedSyllabus.syllabus)) {
             throw new Error("Multi-LLM Engine failed to produce valid syllabus array");
        }

        // --- END REPLACEMENT ---

        // Store raw log (Stringify the final object since we don't have a single text string anymore)
        try {
          await RawLLMResponse.create({
            responseText: JSON.stringify(generatedSyllabus),
            careerName: careerName.trim(),
            requestHash,
            model: "Multi-LLM-Pipeline" 
          });
        } catch (storeError) {
          console.warn('⚠️ [Blueprint] Failed to store raw LLM response:', storeError.message);
        }

        // Normalize using your existing robust function
        // Note: The generator output format matches what normalizeRoadmapData expects
        roadmapData = normalizeRoadmapData(generatedSyllabus, careerName, selectedTools, careerFundamentals);

        if (!roadmapData.domains || !Array.isArray(roadmapData.domains)) {
          throw new Error('Normalization failed: Invalid roadmap structure');
        }

      } catch (llmError) {
        console.error('❌ [Blueprint] Blueprint generation failed:', llmError.message);
        return res.status(500).json({ 
          error: 'Failed to generate roadmap',
          details: llmError.message,
          message: 'Could not create your career roadmap. Please try again.'
        });
      }

      // Create Database Entry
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
      // ... (Keep existing Cache Hit logic) ...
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
