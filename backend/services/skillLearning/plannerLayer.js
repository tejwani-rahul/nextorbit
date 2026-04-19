const { plannerOutputSchema } = require('../../schemas/skillLearningSchema');
const {
  normalizeGeneratedIdsAndOrder,
  sanitizeGeneratedSkillPayload,
  generateStructuredWithRetries,
} = require('./generationUtils');

function buildPlannerPrompt(skillName, context = {}) {
  const { targetLevel, timeConstraint, userExperience } = context;

  return `You are a Principal Curriculum Director who has designed university-level and hiring-ready training programs for 15+ years across every major skill domain.

Design the HIGH-LEVEL roadmap architecture for a comprehensive, professional-grade course on "${skillName}".

INPUT CONTRACT:
- The input MUST be a concrete technical skill or tool (examples: "React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Docker").
- Treat career/job-role inputs (examples: "Frontend Developer", "Software Engineer", "Data Scientist") as INVALID for this planner.
- If the skill name has spelling errors or poor casing, correct them in your output (e.g., "reactjs" → "React", "Next js" → "Next.js", "docker" → "Docker", "ml" → "Machine Learning").
- Do not broaden "${skillName}" into a career-track curriculum. Keep it strictly skill-scoped.

${targetLevel ? `Target Level Focus: ${targetLevel}` : ''}
${timeConstraint?.maxHours ? `Time Budget: max ${timeConstraint.maxHours} hours` : ''}
${timeConstraint?.preferredPace ? `Pace: ${timeConstraint.preferredPace}` : ''}
${userExperience ? `Learner background: ${userExperience}` : ''}

---

PLANNER LAYER OBJECTIVE:
- Create a blueprint: levels, modules, topic blueprints, module projects, and ordered learning flow.
- Do NOT produce deep unit/task detail. The Learning Layer will expand topics into units.
- Include a moduleProject for EVERY module — a capstone exercise the student builds after completing the module.

LEVEL DESIGN RULES:
- beginner, intermediate, advanced must ALL be present.
- Each level MUST include 3-5 modules (never fewer than 3).
- Each module MUST include 3-5 topicBlueprints (variable based on module complexity).
- Each module MUST include a moduleProject with title, description (≥12 chars), 3-4 concrete requirements, estimatedTime, and difficulty.

COMPLETENESS REQUIREMENTS (adapt these to "${skillName}"):
BEGINNER must cover all foundational building blocks:
  - Core syntax/primitives/fundamentals
  - Control flow, logic, and decision-making
  - Primary data structures or organizational abstractions
  - Basic input/output, communication, or interaction patterns
  - Functions/methods and code reuse/modularity
  - Error handling, debugging basics

INTERMEDIATE must cover real-world project skills:
  - Deep dive into the skill's paradigm (OOP, functional, reactive, etc.)
  - Standard library, ecosystem, and commonly-used frameworks
  - Data management: persistence, serialization, database interaction
  - Working with external systems: APIs, network I/O, integrations
  - Testing strategies: unit testing, integration testing, mocking

ADVANCED must prepare for production systems and expert-level work:
  - Advanced features (metaprogramming, generics, concurrency, etc.)
  - System design, architecture patterns, and scalability
  - Security best practices and vulnerability prevention
  - Performance optimization and memory management
  - CI/CD, deployment, and production operations

FLOW RULES:
- Add level.learningFlow as ordered milestones (5-8 per level).
- Concrete transitions, not generic phases.

NAMING QUALITY RULES:
- Generic names are BANNED: "Introduction", "Basics", "Core Concepts", "Overview".
- Every title must be domain-specific and concrete.

TIME ESTIMATE RULES:
- Beginner: 40-60 hours, Intermediate: 50-80 hours, Advanced: 60-100 hours
- Module hours should sum to approximately the level total.
- Topic blueprint hours should sum to approximately the module total.

OUTPUT FORMAT (strict JSON only):
{
  "skillName": "${skillName}",
  "description": "Concise skill description",
  "category": "Category (Programming, Data Science, Design, etc.)",
  "levels": [
    {
      "level": "beginner",
      "title": "Descriptive title specific to ${skillName}",
      "description": "What the learner can do after (min 15 chars)",
      "prerequisites": [],
      "learningObjectives": ["Obj 1", "Obj 2", "Obj 3", "Obj 4"],
      "learningFlow": ["Milestone 1", "Milestone 2", "Milestone 3", "Milestone 4", "Milestone 5"],
      "estimatedTime": {"hours": 50, "minutes": 0},
      "modules": [
        {
          "title": "Domain-specific module title",
          "estimatedTime": {"hours": 12, "minutes": 0},
          "topicBlueprints": [
            {"title": "Specific topic title", "estimatedTime": {"hours": 3, "minutes": 0}}
          ],
          "moduleProject": {
            "title": "Capstone project title",
            "description": "What to build end-to-end (≥12 chars)",
            "requirements": ["Concrete deliverable 1", "Concrete deliverable 2", "Concrete deliverable 3"],
            "estimatedTime": {"hours": 3, "minutes": 0},
            "difficulty": "beginner"
          }
        }
      ]
    }
  ],
  "totalEstimatedTime": {"hours": 180, "minutes": 0},
  "keySkillAreas": ["Area 1", "Area 2", "Area 3", "Area 4", "Area 5"],
  "realWorldApplications": [
    {"title": "App 1", "description": "Use case (min 15 chars)", "industry": "Technology", "complexity": "beginner"},
    {"title": "App 2", "description": "Use case (min 15 chars)", "industry": "Finance", "complexity": "intermediate"},
    {"title": "App 3", "description": "Use case (min 15 chars)", "industry": "Healthcare", "complexity": "advanced"}
  ],
  "reasoning": "Explain structure choices (min 30 chars)"
}

TOKEN BUDGET — be concise:
- Keep text fields short (15-80 chars). No verbose padding.
- moduleProject.requirements: 3-4 concrete items, each 10-40 chars.
- Do NOT add extra fields not shown above.

CRITICAL VALIDATION RULES:
- Every level: 3-5 modules, each with 3-5 topicBlueprints.
- Every module MUST have a moduleProject.
- Level descriptions ≥ 15 chars, reasoning ≥ 30 chars.
- realWorldApplications descriptions ≥ 15 chars.
- Return strict JSON only. No markdown, no commentary, no code fences.`;
}

async function generateSkillRoadmapPlan(skillName, context = {}) {
  console.log(`[Planner Layer] Generating roadmap plan for: "${skillName}"`);

  const prompt = buildPlannerPrompt(skillName, context);

  const validated = await generateStructuredWithRetries({
    label: `Planner:${skillName}`,
    prompt,
    schema: plannerOutputSchema,
    tier: 'SKILL_ROADMAP',
    temperature: 0.2,
    maxTokens: 8000,
    systemPrompt: `You are a curriculum architecture planner API for "${skillName}". Generate a comprehensive plan with 3-5 modules per level, 3-5 topic blueprints per module, and a moduleProject for each module. Output strict JSON only.`,
  });

  const normalized = normalizeGeneratedIdsAndOrder(validated);
  const sanitized = sanitizeGeneratedSkillPayload(normalized);

  console.log(`[Planner Layer] Plan generated with ${sanitized.levels?.length || 0} levels`);

  return sanitized;
}

module.exports = {
  generateSkillRoadmapPlan,
};
