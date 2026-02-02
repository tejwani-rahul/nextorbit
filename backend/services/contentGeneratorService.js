const { callRoadmapLLM, parseJSONResponse } = require('./roadmapLLMService');
const CareerRoadmap = require('../models/CareerRoadmap');
const { model } = require('mongoose');

/**
 * Enriches a specific module (Topic) within a roadmap with detailed content.
 * Updates the shared Blueprint so future users benefit from this generation.
 * 
 * @param {string} blueprintId - The MongoDB _id of the CareerRoadmap
 * @param {string} domainId - ID of the domain (e.g., "frontend-react")
 * @param {string} topicId - ID of the topic (e.g., "frontend-react-topic-1")
 * @param {string} moduleName - Display name of the module (e.g., "React Hooks")
 * @param {Array} units - Array of unit objects to enrich
 */
exports.enrichModuleContent = async (blueprintId, domainId, topicId, moduleName, units) => {
  try {
    // 1. Construct Context for the LLM
    const unitsList = units.map(u => `- ${u.title}`).join('\n');
    
    const prompt = `
      You are a Technical Course Author.
      Generate detailed learning content for the module: "${moduleName}".
      
      CONTEXT (Units to cover):
      ${unitsList}

      INSTRUCTIONS:
      For EACH unit listed above, provide a JSON object with:
      1. "title": The exact title provided.
      2. "description": A clear, concise explanation (2-3 sentences).
      3. "keyTakeaways": An array of 2-3 bullet points.
      4. "exampleCode": A short code snippet demonstrating the concept (string). If not applicable, use null.

      OUTPUT FORMAT (Strict JSON):
      {
        "enrichedUnits": [
          {
            "title": "Unit Title",
            "description": "Explanation here...",
            "keyTakeaways": ["Point 1", "Point 2"],
            "exampleCode": "const x = 1;"
          }
        ]
      }
    `;

    // 2. Call LLM
    console.log(`🤖 [Content Gen] calling LLM for "${moduleName}"...`);
    const llmResponse = await callRoadmapLLM(prompt, {
      systemPrompt: "You are a Content Generator API. Output valid JSON only.",
      model: process.env.CareerContent_MODEL || 'openrouter/free',
      temperature: 0.3, // Lower temperature for factual consistency
      maxTokens: 2500
    });

    const parsedData = parseJSONResponse(llmResponse);
    
    if (!parsedData.enrichedUnits || !Array.isArray(parsedData.enrichedUnits)) {
      throw new Error('Invalid structure returned from LLM');
    }

    // 3. Update the Shared Blueprint in MongoDB
    const blueprint = await CareerRoadmap.findById(blueprintId);
    if (!blueprint) throw new Error('Blueprint not found');

    let isUpdated = false;

    // Locate the specific Topic within the nested structure
    // Structure: roadmapData -> domains[] -> topics[] -> units[]
    if (blueprint.roadmapData && Array.isArray(blueprint.roadmapData.domains)) {
      
      const domain = blueprint.roadmapData.domains.find(d => d.id === domainId);
      
      if (domain && Array.isArray(domain.topics)) {
        const topic = domain.topics.find(t => t.id === topicId);
        
        if (topic && Array.isArray(topic.units)) {
          // Merge generated content into existing units
          topic.units = topic.units.map(existingUnit => {
            // Find matching generated unit (fuzzy match title to be safe)
            const generatedUnit = parsedData.enrichedUnits.find(g => 
              g.title.toLowerCase().trim() === existingUnit.title.toLowerCase().trim()
            );

            if (generatedUnit) {
              isUpdated = true;
              return {
                ...existingUnit,
                description: generatedUnit.description,
                keyTakeaways: generatedUnit.keyTakeaways,
                exampleCode: generatedUnit.exampleCode,
                isEnriched: true
              };
            }
            return existingUnit;
          });
        }
      }
    }

    if (isUpdated) {
      // Mongoose 'Mixed' types require manual marking
      blueprint.markModified('roadmapData');
      await blueprint.save();
      console.log(`💾 [Content Gen] Saved enriched content for "${moduleName}" to DB.`);
      
      // Return the newly merged units from the blueprint to ensure frontend consistency
      const updatedDomain = blueprint.roadmapData.domains.find(d => d.id === domainId);
      const updatedTopic = updatedDomain.topics.find(t => t.id === topicId);
      return updatedTopic.units;
    } else {
      console.warn(`⚠️ [Content Gen] No updates were applied. Check ID matching.`);
      return parsedData.enrichedUnits; // Fallback
    }

  } catch (error) {
    console.error(`❌ [Content Gen] Failed: ${error.message}`);
    throw error;
  }
};
