const { plannerOutputSchema } = require('../../schemas/skillLearningSchema');
const {
  SKILL_PLANNER_MODEL,
  normalizeGeneratedIdsAndOrder,
  sanitizeGeneratedSkillPayload,
  generateStructuredWithRetries,
} = require('./generationUtils');

function buildPlannerPrompt(skillName, context = {}) {
  const { targetLevel, timeConstraint, userExperience } = context;

  return `You are a Principal Curriculum Director who has designed university-level and hiring-ready training programs for 15+ years.

Design the HIGH-LEVEL roadmap architecture for a professional-grade course on "${skillName}".

${targetLevel ? `Target Level Focus: ${targetLevel}` : ''}
${timeConstraint?.maxHours ? `Time Budget: max ${timeConstraint.maxHours} hours` : ''}
${timeConstraint?.preferredPace ? `Pace: ${timeConstraint.preferredPace}` : ''}
${userExperience ? `Learner background: ${userExperience}` : ''}

---

PLANNER LAYER OBJECTIVE:
- Create a high-level blueprint only: levels, modules, topic blueprints, and ordered learning flow.
- Do NOT produce deep unit/task detail. That belongs to the Learning Layer.

LEVEL DESIGN RULES:
- beginner, intermediate, advanced must all be present.
- Each level must include at least 2 modules (prefer 3-6 where scope requires).
- Each module must include topicBlueprints (2-6 topic entries) describing sub-domain flow.
- Keep all module/topic descriptions empty strings ("") to align with storage conventions.
- Topic titles must be specific to "${skillName}" and should read like interview-ready coverage items.

FLOW RULES:
- Add level.learningFlow as ordered milestones showing progression for the level.
- learningFlow should include concrete transitions (e.g., "Build core primitives", "Integrate APIs", "Production hardening").
- The flow should represent clear prerequisite sequencing, not random ordering.

NAMING QUALITY RULES:
- Generic names are banned.
- BAD module names: "Introduction", "Basics", "Advanced Topics".
- BAD topic names: "Core Concepts", "Hands-on Practice", "Key Ideas".
- GOOD names are domain-specific and not portable to unrelated courses.

OUTPUT FORMAT (strict JSON only):
{
  "skillName": "${skillName}",
  "description": "Concise skill description",
  "category": "Programming",
  "levels": [
    {
      "level": "beginner",
      "title": "Beginner title",
      "description": "Level outcome summary",
      "prerequisites": ["Prereq 1", "Prereq 2"],
      "learningObjectives": ["Objective 1", "Objective 2", "Objective 3"],
      "learningFlow": ["Flow milestone 1", "Flow milestone 2", "Flow milestone 3"],
      "estimatedTime": { "hours": 50, "minutes": 0 },
      "modules": [
        {
          "id": "beginner-module-1",
          "title": "Specific module title",
          "description": "",
          "estimatedTime": { "hours": 10, "minutes": 0 },
          "order": 1,
          "topicBlueprints": [
            {
              "id": "beginner-module-1-topic-1",
              "title": "Specific planned topic",
              "description": "",
              "estimatedTime": { "hours": 3, "minutes": 0 },
              "order": 1
            }
          ]
        }
      ]
    }
  ],
  "totalEstimatedTime": { "hours": 160, "minutes": 0 },
  "keySkillAreas": ["Area 1", "Area 2", "Area 3"],
  "realWorldApplications": [
    { "title": "Application 1", "description": "Concrete use case", "industry": "Technology", "complexity": "beginner" },
    { "title": "Application 2", "description": "Concrete use case", "industry": "Finance", "complexity": "intermediate" },
    { "title": "Application 3", "description": "Concrete use case", "industry": "Healthcare", "complexity": "advanced" }
  ],
  "reasoning": "Why this roadmap structure covers the skill comprehensively"
}

CRITICAL:
- Every level must include modules and topicBlueprints.
- Keep descriptions for module and topicBlueprint as empty strings.
- Return strict JSON only. No markdown.`;
}

async function generateSkillRoadmapPlan(skillName, context = {}) {
  console.log(`[Planner Layer] Generating roadmap plan for: "${skillName}"`);

  const prompt = buildPlannerPrompt(skillName, context);

  const validated = await generateStructuredWithRetries({
    label: `Planner:${skillName}`,
    prompt,
    schema: plannerOutputSchema,
    model: SKILL_PLANNER_MODEL,
    temperature: 0.2,
    maxTokens: 7000,
    systemPrompt: 'You are a curriculum architecture planner API. Generate only high-level plan structure and ordered flow. Output strict JSON only.',
  });

  const normalized = normalizeGeneratedIdsAndOrder(validated);
  const sanitized = sanitizeGeneratedSkillPayload(normalized);

  console.log(`[Planner Layer] Plan generated with ${sanitized.levels?.length || 0} levels`);

  return sanitized;
}

module.exports = {
  generateSkillRoadmapPlan,
};
