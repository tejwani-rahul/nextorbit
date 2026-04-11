const { learningLevelExpansionSchema } = require('../../schemas/skillLearningSchema');
const {
  SKILL_BUILDER_MODEL,
  wait,
  slugifyFragment,
  sanitizeGeneratedSkillPayload,
  prefixLevelIds,
  generateStructuredWithRetries,
} = require('./generationUtils');

// ─────────────────────────────────────────────────────────────────────────────
// Level-specific instruction blocks
// ─────────────────────────────────────────────────────────────────────────────

const LEVEL_INSTRUCTIONS = {
  beginner: `BEGINNER — foundational content. Assume no prior knowledge.
- Unit depth: vary by complexity. Simple topics: 2 units. Taxonomy topics (types/operators/collections): 3-5 units.`,

  intermediate: `INTERMEDIATE — applied proficiency with real-world scenarios.
- Unit depth: vary by complexity. Narrow topics: 2-3 units. Pattern/strategy topics: 3-5 units.`,

  advanced: `ADVANCED — production mastery, senior-level.
- Unit depth: vary by complexity. Focused topics: 2-3 units. Architecture/security topics: 3-5 units.`,
};

function normalizeTitleToken(value) {
  if (typeof value !== 'string') return '';
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findByTitle(items = [], title) {
  const expected = normalizeTitleToken(title);
  if (!expected) return null;
  return items.find((item) => normalizeTitleToken(item?.title) === expected) || null;
}

function ensurePlannerCoverage(levelData, expansionOutput) {
  const plannerModules = Array.isArray(levelData?.modules) ? levelData.modules : [];
  const expandedModules = Array.isArray(expansionOutput?.modules) ? expansionOutput.modules : [];
  const issues = [];

  plannerModules.forEach((plannerModule, moduleIndex) => {
    const expandedModule = findByTitle(expandedModules, plannerModule.title);
    if (!expandedModule) {
      issues.push({
        path: ['modules', moduleIndex],
        message: `Missing module "${plannerModule.title}" from expansion output.`,
      });
      return;
    }

    const plannerTopics = Array.isArray(plannerModule.topicBlueprints)
      ? plannerModule.topicBlueprints
      : [];
    const expandedTopics = Array.isArray(expandedModule.topics)
      ? expandedModule.topics
      : [];

    plannerTopics.forEach((plannerTopic, topicIndex) => {
      const expandedTopic = findByTitle(expandedTopics, plannerTopic.title);
      if (!expandedTopic) {
        issues.push({
          path: ['modules', moduleIndex, 'topics', topicIndex],
          message: `Missing topic "${plannerTopic.title}" under module "${plannerModule.title}".`,
        });
      }
    });
  });

  if (issues.length > 0) {
    const error = new Error('Learning layer output is missing planned modules/topics.');
    error.issues = issues;
    throw error;
  }

  return expansionOutput;
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-level prompt builder — all modules in ONE call, units-only output
// ─────────────────────────────────────────────────────────────────────────────

function buildLevelExpansionPrompt(skillName, levelData) {
  const levelName = levelData.level;
  const instructions = LEVEL_INSTRUCTIONS[levelName] || LEVEL_INSTRUCTIONS.intermediate;
  const modules = levelData.modules || [];

  const moduleList = modules.map((mod, mIdx) => {
    const topics = (mod.topicBlueprints || [])
      .map((t, i) => `      ${i + 1}. ${t.title} (~${t.estimatedTime?.hours || 2}h)`)
      .join('\n');
    return `  Module ${mIdx + 1}: "${mod.title}" (~${mod.estimatedTime?.hours || 10}h)\n    Topics:\n${topics}`;
  }).join('\n\n');

  return `You are a curriculum API. Expand ALL topics into units for the ${levelName} level of a "${skillName}" course.

LEVEL: ${levelName}
${modules.length} MODULES TO EXPAND:

${moduleList}

${instructions}

RULES:
1. Expand ALL topics from ALL modules. Do NOT drop, merge, or rename any.
2. Each topic → 2–6 units depending on complexity. Each unit is just a title + estimated time.
3. Unit titles must be SPECIFIC concepts, not generic. BANNED: "Introduction to X", "Overview of X", "Basics of X".
4. Generate 2-3 learningObjectives per module.

TOKEN BUDGET — this output must be compact:
- Unit titles: 3-8 words. No padding.
- estimatedTime: {"hours": 0, "minutes": 45} format for units.
- Do NOT include tasks, descriptions, practicalTasks, or any extra fields.

OUTPUT: strict JSON. No markdown, no commentary, no code fences.
{
  "modules": [
    {
      "title": "Exact module title from above",
      "learningObjectives": ["obj1", "obj2"],
      "topics": [
        {
          "title": "Exact topic title from blueprint",
          "estimatedTime": {"hours": 3, "minutes": 0},
          "units": [
            {"title": "Specific concept name", "estimatedTime": {"hours": 0, "minutes": 45}},
            {"title": "Another specific concept", "estimatedTime": {"hours": 0, "minutes": 45}}
          ]
        }
      ]
    }
  ]
}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalize the lightweight expansion output into full module structure
// ─────────────────────────────────────────────────────────────────────────────

function normalizeExpansionToFullLevel(levelData, expansionOutput) {
  const levelName = levelData.level;
  const plannerModules = levelData.modules || [];
  const expandedModules = expansionOutput.modules || [];

  const assembledModules = plannerModules.map((plannerMod, mIdx) => {
    const expanded = findByTitle(expandedModules, plannerMod.title) || {};
    const expandedTopics = expanded.topics || [];
    const plannedTopics = plannerMod.topicBlueprints || [];

    const moduleToken = slugifyFragment(plannerMod.title, `module-${mIdx + 1}`);
    const moduleId = plannerMod.id || `${levelName}-module-${mIdx + 1}-${moduleToken}`;

    const fallbackLearningObjectives = plannedTopics
      .slice(0, 3)
      .map((topic) => `Demonstrate practical understanding of ${topic.title}`);
    const moduleLearningObjectives = Array.isArray(expanded.learningObjectives)
      && expanded.learningObjectives.length > 0
      ? expanded.learningObjectives
      : fallbackLearningObjectives;

    // Build topics using planner order/titles to guarantee exact plan fidelity.
    const topics = plannedTopics.map((plannerTopic, tIdx) => {
      const topicData = findByTitle(expandedTopics, plannerTopic.title) || {};
      const topicToken = slugifyFragment(plannerTopic.title, `topic-${tIdx + 1}`);
      const topicId = `${moduleId}-topic-${tIdx + 1}-${topicToken}`;

      const subtopics = (topicData.units || []).map((unit, uIdx) => {
        const unitToken = slugifyFragment(unit.title, `subtopic-${uIdx + 1}`);
        return {
          id: `${topicId}-subtopic-${uIdx + 1}-${unitToken}`,
          title: unit.title,
          description: '',
          keyPoints: [],
          estimatedTime: unit.estimatedTime || { hours: 0, minutes: 45 },
          order: uIdx + 1,
          tasks: [],
          resources: { videos: [], documentation: [], tutorials: [] },
          isEnriched: false,
        };
      });

      return {
        id: topicId,
        title: plannerTopic.title,
        description: '',
        learningOutcomes: [],
        estimatedTime: topicData.estimatedTime || plannerTopic.estimatedTime || { hours: 2, minutes: 0 },
        order: tIdx + 1,
        subtopics,
        practicalTasks: [],
      };
    });

    return {
      id: moduleId,
      title: plannerMod.title,
      description: '',
      learningObjectives: moduleLearningObjectives,
      estimatedTime: plannerMod.estimatedTime || { hours: 10, minutes: 0 },
      order: mIdx + 1,
      topics,
      moduleProject: plannerMod.moduleProject,
    };
  });

  return {
    level: levelData.level,
    name: levelData.level,
    title: levelData.title,
    description: levelData.description || levelData.title,
    prerequisites: levelData.prerequisites || [],
    learningObjectives: levelData.learningObjectives || [],
    estimatedTime: levelData.estimatedTime || { hours: 50, minutes: 0 },
    modules: assembledModules,
    topics: [], // No duplication — topics live inside modules only
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Expand a single level — ONE LLM call for all modules (~2000-3000 tokens out)
// ─────────────────────────────────────────────────────────────────────────────

async function expandSingleLevel(skillName, levelData) {
  const levelName = levelData.level;
  const moduleCount = (levelData.modules || []).length;
  console.log(`   [Learning Layer:${levelName}] Expanding ${moduleCount} modules in ONE call...`);

  const prompt = buildLevelExpansionPrompt(skillName, levelData);

  const validated = await generateStructuredWithRetries({
    label: `Learning:${skillName}:${levelName}`,
    prompt,
    schema: learningLevelExpansionSchema,
    model: SKILL_BUILDER_MODEL,
    temperature: 0.1,
    maxTokens: 5000,
    systemPrompt: `You are a curriculum JSON API. Expand topics into units for the ${levelName} level of "${skillName}". Output only titles and time estimates. Strict JSON, no markdown.`,
    preprocessForValidation: (payload) => ensurePlannerCoverage(levelData, payload),
  });

  const fullLevel = normalizeExpansionToFullLevel(levelData, validated);

  // Run sanitization pipeline
  const wrapped = { levels: [fullLevel] };
  const sanitized = sanitizeGeneratedSkillPayload(wrapped);
  const finalLevel = sanitized.levels[0];

  prefixLevelIds(finalLevel, levelName);

  const totalTopics = (finalLevel.modules || []).reduce((sum, m) => sum + (m.topics?.length || 0), 0);
  const totalUnits = (finalLevel.modules || []).reduce((sum, m) =>
    sum + (m.topics || []).reduce((ts, t) => ts + (t.subtopics?.length || 0), 0), 0);

  console.log(`   [Learning Layer:${levelName}] ✓ ${moduleCount} modules, ${totalTopics} topics, ${totalUnits} units`);
  return finalLevel;
}

// ─────────────────────────────────────────────────────────────────────────────
// Expand full roadmap plan (1 call per level = 3 calls total)
// ─────────────────────────────────────────────────────────────────────────────

async function expandSkillRoadmapPlan(skillPlan) {
  console.log(`[Learning Layer] Expanding roadmap for: "${skillPlan.skillName}"`);

  const expandedLevels = [];

  for (const levelData of (skillPlan.levels || [])) {
    const expandedLevel = await expandSingleLevel(skillPlan.skillName, levelData);
    expandedLevels.push(expandedLevel);

    // Pause between levels to respect rate limits
    if (expandedLevels.length < (skillPlan.levels || []).length) {
      await wait(2000);
    }
  }

  const assembled = {
    ...skillPlan,
    levels: expandedLevels,
  };

  sanitizeGeneratedSkillPayload(assembled);

  console.log(`[Learning Layer] Expansion complete: ${expandedLevels.length} levels`);
  return assembled;
}

module.exports = {
  expandSkillRoadmapPlan,
};
