const { enrichModuleContent } = require('../../services/contentGeneratorService');
const CareerRoadmap = require('../../models/CareerRoadmap');
const CareerRoadmapEnrollment = require('../../models/CareerRoadmapEnrollment');

/**
 * POST /api/roadmap/content
 * Retrieves content for a specific module. 
 * Handles Blueprint IDs, Enrollment IDs, and Hash-based linking.
 */
exports.getModuleContent = async (req, res) => {
  try {
    const { blueprintId, domainId, topicId } = req.body;

    if (!blueprintId || !domainId || !topicId) {
      console.error("Missing Params:", { blueprintId, domainId, topicId });
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // --- ID RESOLUTION LOGIC ---
    let blueprint = null;
    let resolvedBlueprintId = blueprintId;

    // 1. Try finding direct Blueprint by ID
    // (Only if blueprintId looks like a valid ObjectId)
    if (blueprintId.match(/^[0-9a-fA-F]{24}$/)) {
      try {
        blueprint = await CareerRoadmap.findById(blueprintId);
      } catch (castErr) {
        console.warn(`⚠️ [Content] CastError looking up Blueprint by ID "${blueprintId}":`, castErr.message);
      }
    }

    // 2. If not found, treat 'blueprintId' as an Enrollment ID
    if (!blueprint) {
      try {
        const enrollment = blueprintId.match(/^[0-9a-fA-F]{24}$/)
          ? await CareerRoadmapEnrollment.findById(blueprintId)
          : null;
        
        if (enrollment) {
          // CASE A: Linked via Hash (primary path)
          if (enrollment.roadmapHash) {
            blueprint = await CareerRoadmap.findOne({ requestHash: enrollment.roadmapHash });
            if (blueprint) {
              resolvedBlueprintId = blueprint._id;
            }
          } 
          // CASE B: Linked via direct ID (future proofing)
          else if (enrollment.roadmap) {
            blueprint = await CareerRoadmap.findById(enrollment.roadmap);
            if (blueprint) resolvedBlueprintId = blueprint._id;
          }
        }
      } catch (castErr) {
        console.warn(`⚠️ [Content] CastError looking up Enrollment by ID "${blueprintId}":`, castErr.message);
      }
    }

    // 3. Final Check
    if (!blueprint) {
      console.error(`❌ Roadmap not found for ID/Enrollment: ${blueprintId}`);
      return res.status(404).json({ error: 'Roadmap blueprint not found' });
    }

    // --- CONTENT RETRIEVAL LOGIC ---

    // 4. Locate the Target Domain (case-insensitive to handle LLM ID inconsistencies)
    const domainIdLower = domainId.toLowerCase();
    const domain = blueprint.roadmapData.domains.find(
      d => d.id === domainId || d.id?.toLowerCase() === domainIdLower
    );
    if (!domain) {
      const availableIds = blueprint.roadmapData.domains.map(d => d.id);
      console.error(`❌ [Content] Domain "${domainId}" not found. Available: [${availableIds.join(', ')}]`);
      return res.status(404).json({ error: 'Domain not found in roadmap' });
    }

    // 5. Locate the Target Topic (case-insensitive)
    const topicIdLower = topicId.toLowerCase();
    const topic = domain.topics.find(
      t => t.id === topicId || t.id?.toLowerCase() === topicIdLower
    );
    if (!topic) {
      const availableTopicIds = domain.topics.map(t => t.id);
      console.error(`❌ [Content] Topic "${topicId}" not found in domain "${domain.id}". Available: [${availableTopicIds.join(', ')}]`);
      return res.status(404).json({ error: 'Topic not found in domain' });
    }

    // 6. CACHE CHECK: Do we already have descriptions?
    const isCached = topic.units && topic.units.length > 0 && topic.units[0].description;

    if (isCached) {
      return res.json({
        success: true,
        data: {
          topicId: topic.id,
          units: topic.units,
          source: 'cache'
        }
      });
    }

    // 7. GENERATION: Content missing, call the service
    console.log(`📝 [Content Miss] Generating for "${topic.name}" (${domain.tool})...`);
    
    // Pass the Resolved Blueprint ID + rich context for type-aware content generation
    const enrichedUnits = await enrichModuleContent(
      blueprint._id,
      domain.id,   // Use the ACTUAL stored domain ID (not the request one, in case of case mismatch)
      topic.id,    // Use the ACTUAL stored topic ID
      topic.name,
      topic.units,
      {
        careerName: blueprint.roadmapData?.career || blueprint.careerName || 'Software Developer',
        toolName: domain.tool || domain.name || '',
        category: domain.category || '',
        difficulty: topic.difficulty || 'intermediate'
      }
    );

    return res.json({
      success: true,
      data: {
        topicId: topic.id,
        units: enrichedUnits,
        source: 'generated'
      }
    });

  } catch (error) {
    console.error('❌ [Get Content] Error:', error);
    res.status(500).json({ 
      error: 'Failed to retrieve content', 
      details: error.message 
    });
  }
};
