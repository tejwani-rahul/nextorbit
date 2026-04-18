const { callWithCascade, parseJSONResponse } = require('./roadmapLLMService');
const CareerRoadmap = require('../models/CareerRoadmap');

// -------------------------------------------------------
// TYPE-SPECIFIC CONTENT INSTRUCTIONS
// Drives the LLM to produce pedagogically appropriate content
// for each unit type (concept, practice, pattern, pitfall, capstone).
// -------------------------------------------------------

const TYPE_INSTRUCTIONS = {
  concept: [
    'Provide a thorough mental-model explanation.',
    'Explain HOW it works under the hood, not just WHAT it does.',
    'Include a clear analogy or visual metaphor if helpful.',
    '"whyItMatters" should connect this concept to real production codebases.',
    '"exampleCode" should be a concise, runnable demonstration.',
    '"challenge" should be null for concept units.'
  ].join(' '),

  'deep-dive': [
    'Go deeper than normal explanation: include internals, edge cases, and design trade-offs.',
    '"description" should explain underlying mechanics and why they matter in production scenarios.',
    '"whyItMatters" should connect internals knowledge to debugging, performance, or architecture decisions.',
    '"exampleCode" should highlight an implementation detail, instrumentation approach, or under-the-hood behavior.',
    '"commonMistakes" should include misconceptions that happen when developers only know surface-level usage.',
    '"challenge" should be null for deep-dive units unless explicitly practice-oriented.'
  ].join(' '),

  practice: [
    'Focus on hands-on learning — the learner should BUILD something.',
    '"description" should outline the exercise goal and expected outcome.',
    '"exampleCode" should show a COMPLETE, working starter snippet the learner extends.',
    '"challenge" is REQUIRED: include a clear prompt, 2-3 progressive hints, and starter code.',
    '"commonMistakes" should cover pitfalls learners encounter when first implementing this.'
  ].join(' '),

  pattern: [
    'Teach a reusable design/usage pattern.',
    '"description" should explain WHEN and WHY to use this pattern.',
    'Include a brief anti-pattern contrast showing the wrong approach.',
    '"exampleCode" should show the pattern applied in a realistic scenario.',
    '"commonMistakes" should highlight pattern misuse or over-application.',
    '"challenge" should be null for pattern units.'
  ].join(' '),

  pitfall: [
    'This is an anti-pattern / common mistake lesson.',
    '"description" should name the mistake, explain WHY developers make it, and show the correct approach.',
    '"commonMistakes" is REQUIRED — list 2-3 variations of this class of mistake.',
    '"exampleCode" should show the WRONG code, then the CORRECTED version (clearly labelled with comments).',
    '"whyItMatters" should quantify the impact (performance, security, bugs).',
    '"challenge" should be null for pitfall units.'
  ].join(' '),

  'real-world-case': [
    'Frame the unit as a concrete production scenario, incident, or delivery constraint.',
    '"description" should explain context, decision points, and final outcome in a realistic team environment.',
    '"whyItMatters" should emphasize transferable lessons for production delivery.',
    '"exampleCode" should show a practical snippet tied to the case (or null if narrative-only).',
    '"keyTakeaways" should focus on decisions, trade-offs, and operational outcomes.',
    '"challenge" should be null unless the case naturally leads into a build exercise.'
  ].join(' '),

  capstone: [
    'This is a mini-project that synthesizes everything in the module.',
    '"description" should outline the project: what the learner will build and why.',
    '"challenge" is REQUIRED: include a detailed project brief as "prompt", 3-4 architectural hints, and optional starter code.',
    '"exampleCode" should show a key architectural snippet from the finished project.',
    '"keyTakeaways" should summarize the skills demonstrated by completing this project.',
    '"commonMistakes" should list architectural mistakes to avoid in this type of project.'
  ].join(' '),

  'real-world-case': [
    'This is a case-study grounded in a realistic production scenario.',
    '"description" should set the context: the system, constraints, and problem being solved.',
    '"whyItMatters" should connect the case to common situations engineers face in real teams and codebases.',
    '"exampleCode" should show key excerpts or simplified versions of the real-world implementation.',
    '"commonMistakes" should describe incorrect decisions or approaches that teams often take in this scenario.',
    '"challenge" should be an optional follow-up task asking the learner to adapt the case to a new but similar context (or null if not applicable).'
  ].join(' ')
};

const EMPTY_RESOURCES = {
  videos: [],
  documentation: [],
  tutorials: []
};

const DEFAULT_RESOURCE_RETRY_TTL_MS = 6 * 60 * 60 * 1000;
const parsedRetryTtl = Number.parseInt(process.env.RESOURCE_FETCH_RETRY_TTL_MS || '', 10);
const RESOURCE_FETCH_RETRY_TTL_MS = Number.isFinite(parsedRetryTtl) && parsedRetryTtl > 0
  ? parsedRetryTtl
  : DEFAULT_RESOURCE_RETRY_TTL_MS;

function getFetchTopicResources() {
  // Lazy import prevents circular dependency when skill services consume content generation.
  // eslint-disable-next-line global-require
  return require('./skillResourceService').fetchTopicResources;
}

function hasNonEmptyResources(resources) {
  if (!resources || typeof resources !== 'object') return false;
  const videos = Array.isArray(resources.videos) ? resources.videos : [];
  const documentation = Array.isArray(resources.documentation) ? resources.documentation : [];
  const tutorials = Array.isArray(resources.tutorials) ? resources.tutorials : [];
  return videos.length > 0 || documentation.length > 0 || tutorials.length > 0;
}

function normalizeResources(resources) {
  if (!resources || typeof resources !== 'object') return { ...EMPTY_RESOURCES };
  return {
    videos: Array.isArray(resources.videos) ? resources.videos : [],
    documentation: Array.isArray(resources.documentation) ? resources.documentation : [],
    tutorials: Array.isArray(resources.tutorials) ? resources.tutorials : []
  };
}

function parseTimestamp(value) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function shouldAttemptResourceFetch(unit, nowMs) {
  if (hasNonEmptyResources(unit.resources)) {
    return false;
  }

  const lastAttemptRaw = unit.resourcesLastAttemptedAt || unit.resourcesFetchedAt;
  const lastAttemptMs = parseTimestamp(lastAttemptRaw);

  if (!lastAttemptMs) {
    return true;
  }

  return nowMs - lastAttemptMs >= RESOURCE_FETCH_RETRY_TTL_MS;
}

/**
 * Enriches resources for roadmap units on-demand and persists into roadmapData.
 *
 * @param {string} blueprintId
 * @param {string} domainId
 * @param {string} topicId
 * @param {Object} context
 * @param {string} [context.careerName]
 * @param {string} [context.toolName]
 * @param {string} [context.moduleName]
 * @param {Object} opts
 * @param {string|null} [opts.unitId]
 */
exports.enrichRoadmapUnitResources = async (
  blueprintId,
  domainId,
  topicId,
  context = {},
  opts = {}
) => {
  const { careerName = 'Software Developer', toolName = '', moduleName = '' } = context;
  const { unitId = null } = opts;

  const blueprint = await CareerRoadmap.findById(blueprintId);
  if (!blueprint) {
    throw new Error('Blueprint not found');
  }

  const domainIdLower = String(domainId).toLowerCase();
  const topicIdLower = String(topicId).toLowerCase();
  const unitIdLower = unitId ? String(unitId).toLowerCase() : null;

  const domain = blueprint.roadmapData?.domains?.find(
    d => d.id === domainId || d.id?.toLowerCase() === domainIdLower
  );
  if (!domain) {
    throw new Error('Domain not found in roadmap');
  }

  const topic = domain.topics?.find(
    t => t.id === topicId || t.id?.toLowerCase() === topicIdLower
  );
  if (!topic || !Array.isArray(topic.units)) {
    throw new Error('Topic not found in domain');
  }

  let resourcesEnrichedCount = 0;
  let isUpdated = false;
  const nowMs = Date.now();
  const resourceScope = [toolName, moduleName, topic.name].filter(Boolean).join(' ');
  const resourceSkillName = [careerName, toolName].filter(Boolean).join(' ').trim() || 'Software Developer';

  for (const unit of topic.units) {
    const currentUnitId = String(unit.id || '');

    if (unitIdLower && currentUnitId.toLowerCase() !== unitIdLower) {
      continue;
    }

    const hasResources = hasNonEmptyResources(unit.resources);
    if (hasResources) {
      if (unit.resourcesFetched !== true || unit.resourcesFetchStatus !== 'success') {
        unit.resourcesFetched = true;
        unit.resourcesFetchStatus = 'success';
        if (!unit.resourcesFetchedAt) {
          unit.resourcesFetchedAt = new Date(nowMs).toISOString();
        }
        isUpdated = true;
      }
      continue;
    }

    if (!shouldAttemptResourceFetch(unit, nowMs)) {
      continue;
    }

    const attemptedAt = new Date().toISOString();

    const resourceQuery = [resourceScope, unit.title].filter(Boolean).join(' ').trim() || unit.title;

    let fetchedResources = { ...EMPTY_RESOURCES };
    let fetchStatus = 'empty';
    try {
      const fetchTopicResources = getFetchTopicResources();
      fetchedResources = normalizeResources(await fetchTopicResources(resourceQuery, resourceSkillName));
      if (hasNonEmptyResources(fetchedResources)) {
        fetchStatus = 'success';
      }
    } catch (error) {
      fetchStatus = 'failed';
      console.warn(`⚠️ [Content Resources] Resource fetch failed for unit "${unit.title}": ${error.message}`);
    }

    unit.resources = fetchedResources;
    unit.resourcesLastAttemptedAt = attemptedAt;
    unit.resourcesFetchStatus = fetchStatus;

    if (fetchStatus === 'success') {
      unit.resourcesFetched = true;
      unit.resourcesFetchedAt = attemptedAt;
      resourcesEnrichedCount += 1;
    } else {
      unit.resourcesFetched = false;
      unit.resourcesFetchedAt = null;
    }

    isUpdated = true;
  }

  if (isUpdated) {
    blueprint.markModified('roadmapData');
    await blueprint.save();
  }

  return {
    units: topic.units,
    resourcesEnrichedCount
  };
};

/**
 * Enriches a specific module (Topic) within a roadmap with detailed content.
 * Updates the shared Blueprint so future users benefit from this generation.
 * 
 * Generates type-aware, contextual content with 6 fields per unit:
 * description, whyItMatters, keyTakeaways, commonMistakes, exampleCode, challenge
 * 
 * @param {string} blueprintId - The MongoDB _id of the CareerRoadmap
 * @param {string} domainId - ID of the domain (e.g., "frontend-react")
 * @param {string} topicId - ID of the topic (e.g., "frontend-react-topic-1")
 * @param {string} moduleName - Display name of the module (e.g., "React Hooks")
 * @param {Array} units - Array of unit objects to enrich
 * @param {Object} context - Roadmap context for the LLM
 * @param {string} context.careerName - e.g., "Full Stack Developer"
 * @param {string} context.toolName - e.g., "React"
 * @param {string} context.category - e.g., "Frontend"
 * @param {string} context.difficulty - e.g., "intermediate"
 */
async function generateUnitLearningContent(moduleName, units, context = {}) {
  try {
    const { careerName = 'Software Developer', toolName = '', category = '', difficulty = 'intermediate' } = context;
    const currentYear = new Date().getFullYear();

    // 1. Build rich unit list with type + difficulty metadata
    const unitsList = units.map((u, i) => {
      const type = u.type || 'concept';
      return `${i + 1}. "${u.title}" [type: ${type}]`;
    }).join('\n');

    // 2. Collect type-specific instruction blocks (only for types present in this batch)
    const presentTypes = [...new Set(units.map(u => u.type || 'concept'))];
    const typeGuidance = presentTypes.map(type => {
      const instruction = TYPE_INSTRUCTIONS[type] || TYPE_INSTRUCTIONS.concept;
      return `### ${type.toUpperCase()} units:\n${instruction}`;
    }).join('\n\n');

    // 3. Build the prompt
    const prompt = `You are a **Senior ${toolName || 'Technical'} Engineer & Course Author** creating deep learning content (${currentYear}).

---

CONTEXT:
- Career Path: "${careerName}"
- Technology: "${toolName}" (Category: ${category || 'General'})
- Module: "${moduleName}"
- Topic Difficulty: ${difficulty}

---

UNITS TO ENRICH (${units.length} total):
${unitsList}

---

TYPE-SPECIFIC INSTRUCTIONS:
Each unit has a [type] tag. Follow the matching instructions below:

${typeGuidance}

---

FOR EVERY UNIT, produce a JSON object with these 7 fields:

1. "title" — The EXACT original title (do NOT rephrase).
2. "description" — A thorough explanation (5-8 sentences). 
   - Start with WHAT it is, explain HOW it works, then WHY it matters in ${toolName || 'this technology'}.
   - Reference ${currentYear} best practices and modern APIs.
   - Target a developer with ${difficulty}-level experience.
3. "whyItMatters" — 2-3 sentences on real-world relevance.
   - How does this concept affect production code, team velocity, or software quality?
4. "keyTakeaways" — 4-5 concise bullet points a developer should remember.
5. "commonMistakes" — Array of 2-3 common mistakes (or null if not applicable).
   - Each item: a short sentence naming the mistake and a brief correction.
6. "exampleCode" — A practical ${toolName || ''} code snippet (or null if purely conceptual).
   - Use ${currentYear} syntax and modern APIs. Include inline comments.
   - For pitfall units: show WRONG code first (commented "// ❌ Wrong"), then CORRECT (commented "// ✅ Correct").
7. "challenge" — Required for practice/capstone, optional for real-world-case, null for concept/deep-dive/pattern/pitfall:
   { "prompt": "What to build...", "hints": ["Hint 1", "Hint 2"], "starterCode": "// optional starter" }

---

QUALITY RULES:
- NO fluff or filler ("In this unit we will learn..." — just teach directly).
- Be SPECIFIC to ${toolName || 'the technology'}, not generic programming advice.
- Code must be runnable, modern (${currentYear}), with brief inline comments.
- Every unit from the INPUT list MUST appear in output. Do NOT skip any.

---

OUTPUT (strict JSON only — no markdown wrappers):
{
  "enrichedUnits": [
    {
      "title": "Exact Unit Title",
      "description": "Thorough explanation...",
      "whyItMatters": "Real-world relevance...",
      "keyTakeaways": ["Point 1", "Point 2", "Point 3", "Point 4"],
      "commonMistakes": ["Mistake 1: ...", "Mistake 2: ..."],
      "exampleCode": "// practical code snippet",
      "challenge": null
    }
  ]
}`;

    // 4. Call LLM with upgraded system prompt and token budget
    console.log(`🤖 [Content Gen] Generating ${units.length} units for "${moduleName}" (${toolName}, ${difficulty})...`);
    const llmResponse = await callWithCascade('CONTENT_GEN', prompt, {
      systemPrompt: `You are an elite technical course author for a career learning platform. Your content teaches developers by combining rigorous technical depth with clear, outcome-focused explanations. Follow instructional design principles: concrete before abstract, show don't tell, and always connect theory to real production use cases. Output strict JSON only — no markdown, no commentary.`,
      temperature: 0.35,
      maxTokens: 8000,
      _label: `ContentGen:${moduleName}`
    });

    const parsedData = parseJSONResponse(llmResponse);

    if (!parsedData.enrichedUnits || !Array.isArray(parsedData.enrichedUnits)) {
      throw new Error('Invalid structure returned from LLM');
    }

    return parsedData.enrichedUnits;
  } catch (error) {
    console.error(`❌ [Content Gen] Failed for "${moduleName}": ${error.message}`);
    throw error;
  }
}

exports.generateUnitLearningContent = generateUnitLearningContent;

exports.enrichModuleContent = async (blueprintId, domainId, topicId, moduleName, units, context = {}) => {
  try {
    const generatedUnits = await generateUnitLearningContent(moduleName, units, context);

    // 5. Update the Shared Blueprint in MongoDB
    const blueprint = await CareerRoadmap.findById(blueprintId);
    if (!blueprint) throw new Error('Blueprint not found');

    let isUpdated = false;
    let matchedCount = 0;

    const domainIdLower = domainId.toLowerCase();
    const topicIdLower = topicId.toLowerCase();

    // Locate the specific Topic within the nested structure
    // Structure: roadmapData -> domains[] -> topics[] -> units[]
    if (blueprint.roadmapData && Array.isArray(blueprint.roadmapData.domains)) {

      const domain = blueprint.roadmapData.domains.find(d => d.id === domainId || d.id?.toLowerCase() === domainIdLower);

      if (domain && Array.isArray(domain.topics)) {
        const topic = domain.topics.find(t => t.id === topicId || t.id?.toLowerCase() === topicIdLower);

        if (topic && Array.isArray(topic.units)) {
          // Merge generated content into existing units
          topic.units = topic.units.map(existingUnit => {
            const existingTitle = existingUnit.title.toLowerCase().trim();

            // Try exact title match first
            let generatedUnit = generatedUnits.find(g =>
              g.title.toLowerCase().trim() === existingTitle
            );

            // Fuzzy fallback: partial match (handles minor LLM rephrasing)
            if (!generatedUnit) {
              generatedUnit = generatedUnits.find(g => {
                const genTitle = g.title.toLowerCase().trim();
                return existingTitle.includes(genTitle) || genTitle.includes(existingTitle);
              });
              if (generatedUnit) {
                console.log(`   🔗 [Fuzzy Match] "${existingUnit.title}" ↔ "${generatedUnit.title}"`);
              }
            }

            if (generatedUnit) {
              isUpdated = true;
              matchedCount++;
              return {
                ...existingUnit,
                description: generatedUnit.description || existingUnit.description,
                whyItMatters: generatedUnit.whyItMatters || null,
                keyTakeaways: generatedUnit.keyTakeaways || existingUnit.keyTakeaways,
                commonMistakes: Array.isArray(generatedUnit.commonMistakes) ? generatedUnit.commonMistakes : null,
                exampleCode: generatedUnit.exampleCode || existingUnit.exampleCode,
                challenge: generatedUnit.challenge && typeof generatedUnit.challenge === 'object'
                  ? generatedUnit.challenge
                  : null,
                isEnriched: true
              };
            }

            console.warn(`   ⚠️ [Unmatched] Unit "${existingUnit.title}" — no LLM output matched`);
            return existingUnit;
          });
        }
      }
    }

    if (matchedCount < units.length) {
      console.warn(`⚠️ [Content Gen] Partial match: ${matchedCount}/${units.length} units enriched for "${moduleName}"`);
    }

    if (isUpdated) {
      // Mongoose 'Mixed' types require manual marking
      blueprint.markModified('roadmapData');
      await blueprint.save();
      console.log(`💾 [Content Gen] Saved ${matchedCount} enriched units for "${moduleName}" to DB.`);

      // Return the newly merged units from the blueprint to ensure frontend consistency
      const updatedDomain = blueprint.roadmapData.domains.find(d => d.id === domainId || d.id?.toLowerCase() === domainIdLower);
      const updatedTopic = updatedDomain.topics.find(t => t.id === topicId || t.id?.toLowerCase() === topicIdLower);
      return updatedTopic.units;
    } else {
      console.warn(`⚠️ [Content Gen] No updates were applied for "${moduleName}". Check ID matching.`);
      return generatedUnits; // Fallback
    }

  } catch (error) {
    console.error(`❌ [Content Gen] Failed for "${moduleName}": ${error.message}`);
    throw error;
  }
};
