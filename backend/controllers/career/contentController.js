const {
  enrichModuleContent,
  enrichRoadmapUnitResources
} = require('../../services/contentGeneratorService');
const CareerRoadmap = require('../../models/CareerRoadmap');
const CareerRoadmapEnrollment = require('../../models/CareerRoadmapEnrollment');

function hasUnitResources(unit) {
  if (!unit || typeof unit !== 'object') return false;

  const resources = unit.resources || {};
  const videos = Array.isArray(resources.videos) ? resources.videos : [];
  const documentation = Array.isArray(resources.documentation) ? resources.documentation : [];
  const tutorials = Array.isArray(resources.tutorials) ? resources.tutorials : [];

  return videos.length > 0 || documentation.length > 0 || tutorials.length > 0;
}

function mergeResourcePayloadIntoUnits(baseUnits, resourceUnits, requestedUnitId = null) {
  if (!Array.isArray(baseUnits) || baseUnits.length === 0) return [];
  if (!Array.isArray(resourceUnits) || resourceUnits.length === 0) return baseUnits;

  const requestedUnitIdLower = requestedUnitId ? String(requestedUnitId).toLowerCase() : null;

  return baseUnits.map(baseUnit => {
    const baseUnitIdLower = String(baseUnit.id || '').toLowerCase();

    if (requestedUnitIdLower && baseUnitIdLower && baseUnitIdLower !== requestedUnitIdLower) {
      return baseUnit;
    }

    const match = resourceUnits.find(resourceUnit => {
      const resourceUnitIdLower = String(resourceUnit.id || '').toLowerCase();
      if (baseUnitIdLower && resourceUnitIdLower) {
        return resourceUnitIdLower === baseUnitIdLower;
      }

      const baseTitle = String(baseUnit.title || '').toLowerCase().trim();
      const resourceTitle = String(resourceUnit.title || '').toLowerCase().trim();
      return baseTitle && resourceTitle && baseTitle === resourceTitle;
    });

    if (!match) {
      return baseUnit;
    }

    const mergedResources = match.resources || baseUnit.resources;
    const mergedHasResources = hasUnitResources({ resources: mergedResources });

    return {
      ...baseUnit,
      resources: mergedResources,
      resourcesFetched: mergedHasResources || match.resourcesFetched === true,
      resourcesFetchedAt: match.resourcesFetchedAt || baseUnit.resourcesFetchedAt || null,
      resourcesLastAttemptedAt: match.resourcesLastAttemptedAt || baseUnit.resourcesLastAttemptedAt || null,
      resourcesFetchStatus: match.resourcesFetchStatus || baseUnit.resourcesFetchStatus || null
    };
  });
}

/**
 * POST /api/roadmap/content
 * Retrieves content for a specific module. 
 * Handles Blueprint IDs, Enrollment IDs, and Hash-based linking.
 */
exports.getModuleContent = async (req, res) => {
  try {
    const { blueprintId, domainId, topicId, unitId } = req.body;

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

    const context = {
      careerName: blueprint.roadmapData?.career || blueprint.careerName || 'Software Developer',
      toolName: domain.tool || domain.name || '',
      category: domain.category || '',
      difficulty: topic.difficulty || 'intermediate',
      moduleName: topic.name
    };

    // 6. CACHE CHECK: Do we already have descriptions?
    const isCached = topic.units && topic.units.length > 0 && topic.units[0].description;

    if (isCached) {
      let units = topic.units;
      let source = 'cache';

      if (unitId) {
        const unitIdLower = String(unitId).toLowerCase();
        const requestedUnit = units.find(
          u => u.id === unitId || String(u.id || '').toLowerCase() === unitIdLower
        );

        if (requestedUnit && !hasUnitResources(requestedUnit)) {
          try {
            const resourceResult = await enrichRoadmapUnitResources(
              blueprint._id,
              domain.id,
              topic.id,
              context,
              { unitId }
            );
            units = mergeResourcePayloadIntoUnits(units, resourceResult.units, unitId);
            if (resourceResult.resourcesEnrichedCount > 0) {
              source = 'cache_resources_generated';
            }
          } catch (resourceError) {
            console.warn(`⚠️ [Content] Resource enrichment skipped on cache path: ${resourceError.message}`);
          }
        }
      }

      return res.json({
        success: true,
        data: {
          topicId: topic.id,
          units,
          source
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
      context
    );

    let units = enrichedUnits;
    let source = 'generated';

    if (unitId) {
      try {
        const resourceResult = await enrichRoadmapUnitResources(
          blueprint._id,
          domain.id,
          topic.id,
          context,
          { unitId }
        );
        units = mergeResourcePayloadIntoUnits(units, resourceResult.units, unitId);
        if (resourceResult.resourcesEnrichedCount > 0) {
          source = 'generated_with_resources';
        }
      } catch (resourceError) {
        console.warn(`⚠️ [Content] Resource enrichment skipped on generation path: ${resourceError.message}`);
      }
    }

    return res.json({
      success: true,
      data: {
        topicId: topic.id,
        units,
        source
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
