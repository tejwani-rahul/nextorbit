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
      blueprint = await CareerRoadmap.findById(blueprintId);
    }

    // 2. If not found, treat 'blueprintId' as an Enrollment ID
    if (!blueprint) {
      // console.log(`🔍 Checking if ID ${blueprintId} is an Enrollment...`);
      const enrollment = await CareerRoadmapEnrollment.findById(blueprintId);
      
      if (enrollment) {
        // CASE A: Linked via Hash (This is your case)
        if (enrollment.roadmapHash) {
          blueprint = await CareerRoadmap.findOne({ requestHash: enrollment.roadmapHash });
          if (blueprint) {
            resolvedBlueprintId = blueprint._id; // Capture the real ID for later
            // console.log(`✅ Resolved Enrollment -> Hash -> Blueprint`);
          }
        } 
        // CASE B: Linked via direct ID (Future proofing)
        else if (enrollment.roadmap) {
          blueprint = await CareerRoadmap.findById(enrollment.roadmap);
          if (blueprint) resolvedBlueprintId = blueprint._id;
        }
      }
    }

    // 3. Final Check
    if (!blueprint) {
      console.error(`❌ Roadmap not found for ID/Enrollment: ${blueprintId}`);
      return res.status(404).json({ error: 'Roadmap blueprint not found' });
    }

    // --- CONTENT RETRIEVAL LOGIC ---

    // 4. Locate the Target Domain
    const domain = blueprint.roadmapData.domains.find(d => d.id === domainId);
    if (!domain) {
      return res.status(404).json({ error: 'Domain not found in roadmap' });
    }

    // 5. Locate the Target Topic
    const topic = domain.topics.find(t => t.id === topicId);
    if (!topic) {
      return res.status(404).json({ error: 'Topic not found in domain' });
    }

    // 6. CACHE CHECK: Do we already have descriptions?
    const isCached = topic.units && topic.units.length > 0 && topic.units[0].description;

    if (isCached) {
      // console.log(`⚡ [Content Cache] Hit for "${topic.name}"`);
      return res.json({
        success: true,
        data: {
          units: topic.units,
          source: 'cache'
        }
      });
    }

    // 7. GENERATION: Content missing, call the service
    console.log(`📝 [Content Miss] Generating for "${topic.name}"...`);
    
    // Pass the Resolved Blueprint ID (The actual CareerRoadmap _id)
    const enrichedUnits = await enrichModuleContent(
      blueprint._id, // Use the ID from the found document
      domainId,
      topicId,
      topic.name,
      topic.units
    );

    return res.json({
      success: true,
      data: {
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
