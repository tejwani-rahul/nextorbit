const { detailedLevelSchema } = require('../../schemas/skillLearningSchema');
const {
  SKILL_BUILDER_MODEL,
  wait,
  normalizeGeneratedIdsAndOrder,
  sanitizeGeneratedSkillPayload,
  prefixLevelIds,
  generateStructuredWithRetries,
} = require('./generationUtils');

const LEVEL_BUILDER_INSTRUCTIONS = {
  beginner: `BEGINNER LEVEL — FOUNDATIONAL CONTENT RULES:
- Explain from scratch with concrete examples and practical progression.
- Preserve module and topic blueprint intent from the planner.
- Use strict hierarchy: Module -> Topic -> Unit.
- Unit depth minimums: narrow topics >=2 units; taxonomy topics >=4 units; broad taxonomy topics >=6 units.
- topic.description and unit.description must be empty strings; unit.keyPoints must be [].
- Every topic must include at least 1 practical task.
- moduleProject is mandatory with at least 3 concrete requirements.`,

  intermediate: `INTERMEDIATE LEVEL — APPLIED COMPETENCY RULES:
- Expand planner topics into architecture, integration, debugging, testing, and performance content.
- Keep Module -> Topic -> Unit hierarchy with concrete outcomes.
- Unit depth minimums: narrow topics >=2 units; taxonomy topics >=4 units; broad taxonomy topics >=6 units.
- topic.description and unit.description must be empty strings; unit.keyPoints must be [].
- Every topic must include at least 1 practical task.
- moduleProject is mandatory with at least 3 concrete requirements.`,

  advanced: `ADVANCED LEVEL — PRODUCTION MASTERY RULES:
- Expand planner topics into scale, reliability, optimization, security, and incident-response coverage.
- Keep Module -> Topic -> Unit hierarchy with advanced trade-off reasoning.
- Unit depth minimums: narrow topics >=2 units; taxonomy topics >=4 units; broad taxonomy topics >=6 units.
- topic.description and unit.description must be empty strings; unit.keyPoints must be [].
- Every topic must include at least 1 practical task.
- moduleProject is mandatory with at least 3 concrete requirements.`,
};

function renderModulePlanWithTopics(modules = []) {
  return modules
    .map((moduleItem, moduleIndex) => {
      const plannedTopics = (moduleItem.topicBlueprints || [])
        .map((topic, topicIndex) => `      ${topicIndex + 1}. ${topic.title}`)
        .join('\n');

      return `${moduleIndex + 1}. "${moduleItem.title}" (est. ${moduleItem.estimatedTime?.hours || 8}h)\n    Planned Topics:\n${plannedTopics || '      - none provided'}`;
    })
    .join('\n');
}

function buildLevelExpansionPrompt(skillName, levelData) {
  const levelName = levelData.level;
  const levelInstructions = LEVEL_BUILDER_INSTRUCTIONS[levelName] || LEVEL_BUILDER_INSTRUCTIONS.intermediate;

  const modulesPlanText = renderModulePlanWithTopics(levelData.modules || []);

  return `You are the Learning Layer for a two-step curriculum system.

Task: Expand ONE pre-planned level of "${skillName}" into detailed learning content.

LEVEL: ${levelName.toUpperCase()}
LEVEL TITLE: ${levelData.title || levelName}
LEVEL DESCRIPTION: ${levelData.description || ''}
LEARNING FLOW: ${(levelData.learningFlow || []).join(' -> ') || 'Not provided'}

PLANNER OUTPUT (must preserve module titles and topic intent):
${modulesPlanText}

${levelInstructions}

SCHEMA RULES:
- Keep ALL modules from planner output (do not drop or merge).
- Keep topic intent aligned with topicBlueprints.
- Each module must contain: id,title,description="",learningObjectives,estimatedTime,order,topics,moduleProject.
- Each topic must contain: id,title,description="",learningOutcomes,estimatedTime,order,units,practicalTasks.
- Each unit must contain: id,title,description="",keyPoints=[],estimatedTime,order,tasks.
- Task type must be one of: theoretical|practical|project|exercise|quiz.
- Return strict JSON only.

OUTPUT JSON SHAPE:
{
  "level": "${levelName}",
  "title": "${levelData.title || levelName}",
  "description": "${levelData.description || ''}",
  "prerequisites": ${JSON.stringify(levelData.prerequisites || [])},
  "learningObjectives": ${JSON.stringify(levelData.learningObjectives || [])},
  "estimatedTime": ${JSON.stringify(levelData.estimatedTime || { hours: 50, minutes: 0 })},
  "modules": [
    {
      "id": "module-id",
      "title": "Planner module title",
      "description": "",
      "learningObjectives": ["Objective 1", "Objective 2"],
      "estimatedTime": {"hours": 10, "minutes": 0},
      "order": 1,
      "topics": [
        {
          "id": "topic-id",
          "title": "Planner-aligned topic title",
          "description": "",
          "learningOutcomes": ["Outcome 1", "Outcome 2"],
          "estimatedTime": {"hours": 4, "minutes": 0},
          "order": 1,
          "units": [
            {
              "id": "unit-id",
              "title": "Specific unit",
              "description": "",
              "keyPoints": [],
              "estimatedTime": {"hours": 1, "minutes": 0},
              "order": 1,
              "tasks": [
                {
                  "id": "task-id",
                  "title": "Specific task",
                  "description": "Concrete instruction",
                  "type": "practical",
                  "estimatedTime": {"hours": 0, "minutes": 45},
                  "order": 1,
                  "isRequired": true
                }
              ]
            }
          ],
          "practicalTasks": [
            {
              "id": "practical-task-id",
              "title": "Hands-on assignment",
              "description": "Concrete practical objective",
              "type": "practical",
              "estimatedTime": {"hours": 1, "minutes": 0},
              "order": 1,
              "isRequired": true
            }
          ]
        }
      ],
      "moduleProject": {
        "title": "Module project",
        "description": "Concrete project deliverables",
        "requirements": ["Req 1", "Req 2", "Req 3"],
        "estimatedTime": {"hours": 4, "minutes": 0},
        "difficulty": "${levelName}"
      }
    }
  ]
}`;
}

async function expandSingleLevel(skillName, levelData) {
  const levelName = levelData.level;
  console.log(`   [Learning Layer:${levelName}] Expanding level...`);

  const prompt = buildLevelExpansionPrompt(skillName, levelData);

  const validated = await generateStructuredWithRetries({
    label: `Learning:${skillName}:${levelName}`,
    prompt,
    schema: detailedLevelSchema,
    model: SKILL_BUILDER_MODEL,
    temperature: 0.1,
    maxTokens: 7800,
    systemPrompt: `You are a meticulous curriculum learning API for ${skillName}. Preserve planner intent and output strict JSON only.`,
  });

  const wrappedForNormalization = { levels: [validated] };
  const normalized = normalizeGeneratedIdsAndOrder(wrappedForNormalization);
  const sanitized = sanitizeGeneratedSkillPayload(normalized);
  const finalLevel = sanitized.levels[0];

  prefixLevelIds(finalLevel, levelName);

  console.log(`   [Learning Layer:${levelName}] Expanded ${finalLevel.modules?.length || 0} modules`);

  return finalLevel;
}

async function expandSkillRoadmapPlan(skillPlan) {
  console.log(`[Learning Layer] Expanding roadmap for: "${skillPlan.skillName}"`);

  const expandedLevels = [];

  for (const levelData of (skillPlan.levels || [])) {
    const expandedLevel = await expandSingleLevel(skillPlan.skillName, levelData);
    expandedLevels.push(expandedLevel);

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
