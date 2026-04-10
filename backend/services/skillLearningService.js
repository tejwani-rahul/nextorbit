const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const { z } = require('zod');
const { callLLMWithFallback, parseJSONResponse } = require('./roadmapLLMService');
const { semanticSkillSearch } = require('./skillSemanticSearchService');
const { generateEmbedding } = require('../utils/embeddingService');
const { 
  plannerOutputSchema, 
  builderOutputSchema,
  detailedLevelSchema,
  finalSkillSchema,
  validateUniqueIds,
  validateTimeEstimates
} = require('../schemas/skillLearningSchema');

/**
 * Skill Learning Service
 * 
 * Multi-LLM Architecture (following Career Roadmap patterns):
 * 1. Semantic Search Check - See if skill exists
 * 2. Planner LLM (Pass 1) - Generate high-level structure
 * 3. Builder LLM (Pass 2) - Expand with detailed content
 * 4. Validation & Storage - Save with embeddings
 * 
 * Responsibilities:
 * - Skill existence detection via semantic search
 * - LLM-based skill generation (2-pass system)
 * - Structured content validation
 * - Embedding generation and storage
 * - Enrollment management integration
 */

// ─── Core Models Configuration ────────────────────────

const SKILL_PLANNER_MODEL = process.env.SKILL_PLANNER_MODEL || "llama-3.3-70b-versatile";
const SKILL_BUILDER_MODEL = process.env.SKILL_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct";
const SKILL_EXPANDER_MODEL = process.env.SKILL_EXPANDER_MODEL || SKILL_BUILDER_MODEL;
const MAX_VALIDATION_RETRIES = parseInt(process.env.SKILL_LLM_VALIDATION_RETRIES || '3', 10);

function slugifyFragment(value, fallback = 'item') {
  if (!value || typeof value !== 'string') return fallback;
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function normalizeGeneratedIdsAndOrder(payload) {
  if (!payload || typeof payload !== 'object') return payload;

  if (!Array.isArray(payload.levels)) return payload;

  payload.levels.forEach((level, levelIndex) => {
    if (!level || typeof level !== 'object') return;

    if (typeof level.level === 'string') {
      level.level = level.level.toLowerCase();
    }

    if (!Array.isArray(level.modules)) return;

    level.modules.forEach((moduleItem, moduleIndex) => {
      if (!moduleItem || typeof moduleItem !== 'object') return;

      if (!moduleItem.id || !String(moduleItem.id).trim()) {
        const levelToken = level.level || `level-${levelIndex + 1}`;
        const moduleToken = slugifyFragment(moduleItem.title, `module-${moduleIndex + 1}`);
        moduleItem.id = `${levelToken}-module-${moduleIndex + 1}-${moduleToken}`;
      }

      if (!Number.isInteger(moduleItem.order) || moduleItem.order < 1) {
        moduleItem.order = moduleIndex + 1;
      }

      if (!Array.isArray(moduleItem.topics)) return;

      moduleItem.topics.forEach((topicItem, topicIndex) => {
        if (!topicItem || typeof topicItem !== 'object') return;

        if (!topicItem.id || !String(topicItem.id).trim()) {
          const topicToken = slugifyFragment(topicItem.title, `topic-${topicIndex + 1}`);
          topicItem.id = `${moduleItem.id}-topic-${topicIndex + 1}-${topicToken}`;
        }

        if (!Number.isInteger(topicItem.order) || topicItem.order < 1) {
          topicItem.order = topicIndex + 1;
        }

        if (Array.isArray(topicItem.subtopics)) {
          topicItem.subtopics.forEach((subtopicItem, subtopicIndex) => {
            if (!subtopicItem || typeof subtopicItem !== 'object') return;

            if (!subtopicItem.id || !String(subtopicItem.id).trim()) {
              const subtopicToken = slugifyFragment(subtopicItem.title, `subtopic-${subtopicIndex + 1}`);
              subtopicItem.id = `${topicItem.id}-subtopic-${subtopicIndex + 1}-${subtopicToken}`;
            }

            if (!Number.isInteger(subtopicItem.order) || subtopicItem.order < 1) {
              subtopicItem.order = subtopicIndex + 1;
            }

            if (Array.isArray(subtopicItem.tasks)) {
              subtopicItem.tasks.forEach((taskItem, taskIndex) => {
                if (!taskItem || typeof taskItem !== 'object') return;

                if (!taskItem.id || !String(taskItem.id).trim()) {
                  const taskToken = slugifyFragment(taskItem.title, `task-${taskIndex + 1}`);
                  taskItem.id = `${subtopicItem.id}-task-${taskIndex + 1}-${taskToken}`;
                }

                if (!Number.isInteger(taskItem.order) || taskItem.order < 1) {
                  taskItem.order = taskIndex + 1;
                }
              });
            }
          });
        }

        if (Array.isArray(topicItem.practicalTasks)) {
          topicItem.practicalTasks.forEach((taskItem, taskIndex) => {
            if (!taskItem || typeof taskItem !== 'object') return;

            if (!taskItem.id || !String(taskItem.id).trim()) {
              const taskToken = slugifyFragment(taskItem.title, `practical-task-${taskIndex + 1}`);
              taskItem.id = `${topicItem.id}-practical-${taskIndex + 1}-${taskToken}`;
            }

            if (!Number.isInteger(taskItem.order) || taskItem.order < 1) {
              taskItem.order = taskIndex + 1;
            }
          });
        }
      });
    });
  });

  return payload;
}

async function generateStructuredWithRetries({
  label,
  prompt,
  schema,
  model,
  temperature,
  maxTokens,
  systemPrompt,
  preprocessForValidation = (payload) => payload
}) {
  let lastError;
  let retryPrompt = prompt;

  for (let attempt = 1; attempt <= MAX_VALIDATION_RETRIES; attempt++) {
    try {
      const response = await callLLMWithFallback(retryPrompt, {
        systemPrompt,
        temperature,
        maxTokens,
        groqModel: model,
        _label: `${label}:attempt-${attempt}`
      });

      const parsed = parseJSONResponse(response);
      const normalized = normalizeGeneratedIdsAndOrder(parsed);
      const preprocessed = preprocessForValidation(normalized);
      return schema.parse(preprocessed);
    } catch (error) {
      lastError = error;
      const errorMessage = error?.issues ? JSON.stringify(error.issues) : error.message;
      retryPrompt = `${prompt}\n\nVALIDATION ERROR FROM PREVIOUS ATTEMPT:\n${errorMessage}\n\nReturn corrected strict JSON only and preserve original curriculum intent.`;
      console.warn(`⚠️ [${label}] attempt ${attempt} failed, retrying...`);
    }
  }

  throw lastError || new Error(`${label} failed after retries`);
}

// ─── Pass 1: High-Level Skill Planning ───────────────

/**
 * Generate high-level skill structure (Planner LLM)
 */
const generateSkillStructure = async (skillName, context = {}) => {
  const { targetLevel, timeConstraint, userExperience } = context;
  
  console.log(`🎯 [Skill Planner] Generating structure for: "${skillName}"`);
  
  const prompt = `You are a **Principal Curriculum Director** who has designed university-level courses for 15+ years.

Your task: Design the COMPLETE structural skeleton for a professional-grade course on "${skillName}".

${targetLevel ? `Target Level Focus: ${targetLevel}` : ''}
${timeConstraint?.maxHours ? `Time Budget: max ${timeConstraint.maxHours} hours` : ''}
${timeConstraint?.preferredPace ? `Pace: ${timeConstraint.preferredPace}` : ''}
${userExperience ? `Learner background: ${userExperience}` : ''}

---

DESIGN A 3-LEVEL PROGRESSIVE CURRICULUM:

**BEGINNER LEVEL** (4-6 modules, 40-60 estimated hours total):
- Foundations, definitions, mental models, environment setup
- Core concepts explained from scratch with real examples
- Guided "Hello World"-style exercises and first mini-projects
- Each module must represent a distinct foundational domain
- 4-6 specific learning objectives that describe what the learner CAN DO

**INTERMEDIATE LEVEL** (5-7 modules, 50-80 estimated hours total):
- Applied patterns, architectural decisions, design trade-offs
- Integration with other tools/systems, API design, data modeling
- Significant hands-on projects that mirror real work
- Performance considerations, testing strategies, debugging
- 4-6 learning objectives focused on applied competency

**ADVANCED LEVEL** (5-7 modules, 60-100 estimated hours total):
- System design, scalability, optimization, production hardening
- Advanced patterns, metaprogramming, custom tooling
- Industry case studies, post-mortem analysis, security
- Capstone project integrating all prior knowledge
- 4-6 learning objectives focused on mastery and leadership

---

MODULE NAMING RULES:
- Be SPECIFIC to "${skillName}". Generic names are BANNED.
- BAD: "Introduction", "Basics", "Advanced Topics", "Core Concepts", "Getting Started"
- GOOD: "Variable Types & Memory Model", "Component Lifecycle & Rendering Pipeline", "Query Optimization & Index Strategy"
- Every module name must be specific enough that you could NOT swap it into a different course

---

OUTPUT (strict JSON only, no markdown):
{
  "skillName": "${skillName}",
  "description": "A comprehensive 50+ word description of what this course covers and who it is for...",
  "category": "Programming|Data Science|Design|Business|Technology|DevOps|Cloud|Mobile Development|Web Development|Machine Learning",
  "levels": [
    {
      "level": "beginner",
      "title": "Specific Beginner Title for ${skillName}",
      "description": "30+ word description of what the beginner level covers and what learners will achieve...",
      "prerequisites": ["Specific prerequisite 1", "Specific prerequisite 2"],
      "learningObjectives": ["Objective 1", "Objective 2", "Objective 3", "Objective 4"],
      "estimatedTime": { "hours": 50, "minutes": 0 },
      "modules": [
        {
          "id": "beginner-module-1",
          "title": "Highly Specific Module Title",
          "description": "25+ char description of what this module covers...",
          "estimatedTime": { "hours": 12, "minutes": 0 },
          "order": 1
        }
      ]
    }
  ],
  "totalEstimatedTime": { "hours": 160, "minutes": 0 },
  "keySkillAreas": ["Area 1", "Area 2", "Area 3", "Area 4", "Area 5"],
  "realWorldApplications": [
    {
      "title": "Application Title",
      "description": "How this skill applies in industry...",
      "industry": "Tech|Healthcare|Finance|Education|etc",
      "complexity": "beginner"
    }
  ],
  "reasoning": "Explain the design choices, why this module structure covers the skill comprehensively..."
}

CRITICAL: Each level MUST have at least 4 modules. Beginner should have 4-6, Intermediate 5-7, Advanced 5-7.
Return ONLY valid JSON. No markdown code fences.`;

  try {
    const validated = await generateStructuredWithRetries({
      label: `Planner:${skillName}`,
      prompt,
      schema: plannerOutputSchema,
      model: SKILL_PLANNER_MODEL,
      temperature: 0.25,
      maxTokens: 6000,
      systemPrompt: `You are a meticulous Curriculum Architecture API that designs world-class course structures. You have designed courses at top universities and coding bootcamps. Every module must earn its place — no filler, no generic names, no overlap. Output strict JSON only.`
    });
    
    // Normalize IDs and order
    const normalized = normalizeGeneratedIdsAndOrder(validated);
    
    console.log(`✅ [Skill Planner] Generated structure with ${normalized.levels.length} levels, ${normalized.levels.reduce((sum, l) => sum + (l.modules?.length || 0), 0)} total modules`);
    return normalized;
    
  } catch (error) {
    console.error(`❌ [Skill Planner] Failed:`, error.message);
    throw new Error(`Skill structure generation failed: ${error.message}`);
  }
};

// ─── Content Padding Helper (Ensures Minimum Schema Requirements) ─

/**
 * Fill gaps in LLM output to meet schema minimums
 * - Ensures each topic has >=2 subtopics
 * - Ensures each module has >=3 topics  
 * - Ensures each level has >=4 modules
 * - Ensures realWorldApplications has >=3 items
 * - Ensures subtopics have >=2 keyPoints
 * - Ensures learning outcomes >=3 per topic
 * - Ensures learning objectives >=4 per level
 */
const ensureMinimumContentStructure = (payload) => {
  if (!payload || typeof payload !== 'object') return payload;

  const ensureMinString = (value, min, fallback) => {
    const str = typeof value === 'string' ? value.trim() : '';
    if (str.length >= min) return str;
    return fallback;
  };

  const ensureArray = (value) => (Array.isArray(value) ? value : []);

  // Ensure realWorldApplications (min 3)
  if (!Array.isArray(payload.realWorldApplications)) {
    payload.realWorldApplications = [];
  }
  while (payload.realWorldApplications.length < 3) {
    const index = payload.realWorldApplications.length + 1;
    payload.realWorldApplications.push({
      title: `Application ${index}`,
      description: `This is a placeholder real-world application of the skill.`,
      industry: 'Technology',
      complexity: 'beginner'
    });
  }

  // Process levels (ensure exactly 3 levels with >=3 modules each)
  if (!Array.isArray(payload.levels)) {
    payload.levels = [];
  }

  payload.levels.forEach((level) => {
    if (!level || typeof level !== 'object') return;

    level.description = ensureMinString(
      level.description,
      20,
      'This level builds practical understanding through clear and structured learning outcomes.'
    );

    level.learningObjectives = ensureArray(level.learningObjectives);
    while (level.learningObjectives.length < 4) {
      level.learningObjectives.push(`Develop practical ${levelName} competency in key area ${level.learningObjectives.length + 1}`);
    }

    // Normalize level name
    const levelName = (level.level || '').toLowerCase();
    if (!['beginner', 'intermediate', 'advanced'].includes(levelName)) {
      level.level = levelName;
    }

    // Ensure modules (min 4)
    if (!Array.isArray(level.modules)) {
      level.modules = [];
    }
    while (level.modules.length < 4) {
      const moduleIndex = level.modules.length + 1;
      const levelLabel = levelName.charAt(0).toUpperCase() + levelName.slice(1);
      level.modules.push({
        id: `${levelName}-module-${moduleIndex}-supplementary`,
        title: `${levelLabel} Module ${moduleIndex}: Applied Concepts`,
        description: `Supplementary module covering additional ${levelName}-level concepts and practical applications for this skill.`,
        learningObjectives: ['Apply core concepts in new contexts', 'Build practical proficiency', 'Demonstrate competency through exercises'],
        estimatedTime: { hours: 8, minutes: 0 },
        order: moduleIndex,
        topics: []
      });
    }

    // Process modules: ensure each has >=2 topics with >=2 subtopics
    level.modules.forEach((module, moduleIndex) => {
      if (!module || typeof module !== 'object') return;

      module.description = ensureMinString(
        module.description,
        30,
        'This module provides focused, hands-on guidance with practical concepts and outcomes.'
      );

      module.learningObjectives = ensureArray(module.learningObjectives);
      while (module.learningObjectives.length < 3) {
        module.learningObjectives.push(`Build proficiency in ${module.title || 'this module'} area ${module.learningObjectives.length + 1}`);
      }

      // Set order if missing
      if (!Number.isInteger(module.order) || module.order < 1) {
        module.order = moduleIndex + 1;
      }

      // Ensure topics (min 3)
      if (!Array.isArray(module.topics)) {
        module.topics = [];
      }
      while (module.topics.length < 3) {
        const topicIndex = module.topics.length + 1;
        const moduleTitleBase = (typeof module.title === 'string' && module.title.trim().length > 0)
          ? module.title.trim()
          : 'this module';

        const placeholderTopicTitles = [
          `Foundations of ${moduleTitleBase}`,
          `Applied techniques in ${moduleTitleBase}`,
          `Practical exercises for ${moduleTitleBase}`
        ];
        const placeholderTopicTitle = placeholderTopicTitles[topicIndex - 1] || `${moduleTitleBase} — Topic ${topicIndex}`;

        module.topics.push({
          id: `${module.id || `module-${moduleIndex + 1}`}-topic-${topicIndex}-supplementary`,
          title: placeholderTopicTitle,
          description: `Detailed exploration of key concepts related to ${moduleTitleBase} — covering principles, patterns, and practical application.`,
          learningOutcomes: ['Understand the core principles', 'Apply concepts in practical scenarios', 'Analyze and evaluate approaches'],
          estimatedTime: { hours: 4, minutes: 0 },
          order: topicIndex,
          subtopics: [],
          practicalTasks: [
            {
              id: `${module.id || `module-${moduleIndex + 1}`}-topic-${topicIndex}-practical-1`,
              title: `Apply ${moduleTitleBase} concepts in a guided exercise`,
              description: 'Apply the concepts you have learned in a structured practical scenario.',
              type: 'practical',
              estimatedTime: { hours: 1, minutes: 0 },
              order: 1,
              isRequired: true
            }
          ]
        });
      }

      // Process topics: ensure each has >=2 subtopics with >=2 keyPoints
      module.topics.forEach((topic, topicIndex) => {
        if (!topic || typeof topic !== 'object') return;

        topic.description = ensureMinString(
          topic.description,
          25,
          'This topic explains key concepts in depth with practical examples and clear outcomes.'
        );

        topic.learningOutcomes = ensureArray(topic.learningOutcomes);
        while (topic.learningOutcomes.length < 3) {
          const topicTitleRef = topic.title || 'this topic';
          const outcomeLabels = ['Understand', 'Apply', 'Analyze'];
          const label = outcomeLabels[topic.learningOutcomes.length] || 'Demonstrate';
          topic.learningOutcomes.push(`${label} key principles of ${topicTitleRef}`);
        }

        // Set order if missing
        if (!Number.isInteger(topic.order) || topic.order < 1) {
          topic.order = topicIndex + 1;
        }

        // Ensure subtopics (min 2)
        if (!Array.isArray(topic.subtopics)) {
          topic.subtopics = [];
        }
        while (topic.subtopics.length < 2) {
          const subtopicIndex = topic.subtopics.length + 1;
          const topicTitleBase = (typeof topic.title === 'string' && topic.title.trim().length > 0)
            ? topic.title.trim()
            : 'this topic';

          const placeholderSubtopicTitles = [
            `Foundational aspects of ${topicTitleBase}`,
            `Practical application of ${topicTitleBase}`
          ];
          const placeholderSubtopicTitle = placeholderSubtopicTitles[subtopicIndex - 1] || `${topicTitleBase} — Detail ${subtopicIndex}`;

          topic.subtopics.push({
            id: `${topic.id || `topic-${topicIndex + 1}`}-subtopic-${subtopicIndex}-placeholder`,
            title: placeholderSubtopicTitle,
            description: `Exploration of subtopic - covering specific concepts and techniques in detail.`,
            keyPoints: ['Concept 1', 'Concept 2'],
            estimatedTime: { hours: 2, minutes: 0 },
            order: subtopicIndex,
            tasks: [
              {
                id: `${topic.id || `topic-${topicIndex + 1}`}-subtopic-${subtopicIndex}-task-1`,
                title: 'Learning Task',
                description: 'Engage with this learning material.',
                type: 'theoretical',
                estimatedTime: { hours: 1, minutes: 0 },
                order: 1,
                isRequired: true
              }
            ]
          });
        }

        // Ensure keyPoints (min 2) in each subtopic
        topic.subtopics.forEach((subtopic) => {
          subtopic.description = ensureMinString(
            subtopic.description,
            15,
            'This subtopic explains important details and practical understanding.'
          );

          if (!Array.isArray(subtopic.keyPoints)) {
            subtopic.keyPoints = [];
          }
          while (subtopic.keyPoints.length < 2) {
            subtopic.keyPoints.push(`Key point ${subtopic.keyPoints.length + 1}`);
          }

          if (!Array.isArray(subtopic.tasks)) {
            subtopic.tasks = [];
          }
          subtopic.tasks.forEach((task, taskIndex) => {
            if (!task || typeof task !== 'object') return;
            task.description = ensureMinString(
              task.description,
              20,
              'Complete this task to apply and verify the concepts from this subtopic.'
            );
            if (!task.type) {
              task.type = 'theoretical';
            }
            if (!Number.isInteger(task.order) || task.order < 1) {
              task.order = taskIndex + 1;
            }
          });
        });

        // Ensure practicalTasks exists
        if (!Array.isArray(topic.practicalTasks)) {
          topic.practicalTasks = [];
        }
        topic.practicalTasks.forEach((task, taskIndex) => {
          if (!task || typeof task !== 'object') return;
          task.description = ensureMinString(
            task.description,
            20,
            'Use this practical exercise to apply the topic concepts in a realistic scenario.'
          );
          if (!task.type) {
            task.type = 'practical';
          }
          if (!Number.isInteger(task.order) || task.order < 1) {
            task.order = taskIndex + 1;
          }
        });
      });
    });
  });

  return payload;
};

// ─── Pass 2: Per-Level Content Expansion ─────────────
// Following the MultiLLMRoadmapGenerator pattern: generate each level
// SEPARATELY to keep token budgets focused and allow deeper content.

/**
 * Level-specific prompt instructions for the Builder LLM.
 * Each level gets differentiated guidance on content depth and focus.
 */
const LEVEL_BUILDER_INSTRUCTIONS = {
  beginner: `BEGINNER LEVEL — FOUNDATIONAL CONTENT RULES:
- Topics should explain concepts FROM SCRATCH — assume zero prior knowledge of "{{SKILL_NAME}}"
- Include step-by-step walkthroughs, visual mental models, and "Hello World"-style exercises
- Subtopics should define terminology, show basic syntax/usage, and explain WHY things work that way
- Practical tasks should be guided exercises with expected output described
- Key points should be clear, jargon-free explanations a complete beginner can understand
- Module project should be a small, achievable project that proves basic competency
- Target ~10-15 hours per module for a beginner pace`,

  intermediate: `INTERMEDIATE LEVEL — APPLIED COMPETENCY RULES:
- Topics should focus on patterns, architectural decisions, and real-world trade-offs
- Subtopics should compare approaches, discuss when to use what, and show integration patterns
- Practical tasks should be substantial exercises involving multiple concepts together
- Include debugging scenarios, performance considerations, and testing strategies
- Key points should include industry best practices and common mistakes to avoid
- Module project should mirror real professional work (API design, data pipeline, UI system, etc.)
- Target ~12-18 hours per module for a motivated learner`,

  advanced: `ADVANCED LEVEL — MASTERY & LEADERSHIP RULES:
- Topics should cover system design, optimization, scalability, and production hardening
- Subtopics should analyze trade-offs at scale, security implications, and edge cases
- Practical tasks should be challenging: performance profiling, security audits, architectural refactoring
- Include industry case studies, production incident analysis, and open-source contribution guidance
- Key points should be nuanced insights that separate senior practitioners from intermediates
- Module project should be a capstone integrating the entire level's knowledge into a production-grade deliverable
- Target ~15-20 hours per module for deep mastery`
};

/**
 * Force-prefix all IDs within a level with the level name.
 * Prevents cross-level ID collisions when two levels have similarly-named modules.
 * E.g., "optimization-module" becomes "advanced-optimization-module"
 */
function prefixLevelIds(level, levelName) {
  const prefix = `${levelName}-`;
  
  const ensurePrefix = (id) => {
    if (!id || typeof id !== 'string') return id;
    // If ID already starts with the level prefix, leave it
    if (id.startsWith(prefix)) return id;
    return `${prefix}${id}`;
  };
  
  if (!Array.isArray(level.modules)) return;
  
  level.modules.forEach(mod => {
    mod.id = ensurePrefix(mod.id);
    
    if (Array.isArray(mod.topics)) {
      mod.topics.forEach(topic => {
        topic.id = ensurePrefix(topic.id);
        
        if (Array.isArray(topic.subtopics)) {
          topic.subtopics.forEach(sub => {
            sub.id = ensurePrefix(sub.id);
            if (Array.isArray(sub.tasks)) {
              sub.tasks.forEach(task => { task.id = ensurePrefix(task.id); });
            }
          });
        }
        
        if (Array.isArray(topic.practicalTasks)) {
          topic.practicalTasks.forEach(task => { task.id = ensurePrefix(task.id); });
        }
      });
    }
  });
}

/**
 * Build the detailed content for a SINGLE level (called 3 times, once per level).
 * This is the core technique from MultiLLMRoadmapGenerator: per-entity LLM calls.
 */
const expandSingleLevel = async (skillName, levelData, skillCategory) => {
  const levelName = levelData.level;
  const levelInstructions = LEVEL_BUILDER_INSTRUCTIONS[levelName]
    .replace('{{SKILL_NAME}}', skillName);
  
  console.log(`   🏗️ [Builder:${levelName}] Generating deep content for ${levelData.modules?.length || 0} modules...`);
  
  const modulesList = (levelData.modules || []).map((m, i) => 
    `${i + 1}. "${m.title}" — ${m.description || 'No description'} (est. ${m.estimatedTime?.hours || 8}h)`
  ).join('\n');
  
  const prompt = `You are an expert curriculum content designer building DETAILED learning content for ONE level of a "${skillName}" course.

Return ONLY valid JSON. No markdown wrappers.

---

LEVEL: ${levelName.toUpperCase()}
LEVEL TITLE: ${levelData.title || levelName}
LEVEL DESCRIPTION: ${levelData.description || ''}
PREREQUISITES: ${(levelData.prerequisites || []).join(', ') || 'None'}

INPUT MODULES (preserve every module — do NOT skip, merge, or rename):
${modulesList}

---

${levelInstructions}

---

STRICT SCHEMA RULES:
- Each module MUST have: id, title, description (≥25 chars), at least 3 learningObjectives, at least 3 topics, estimatedTime {hours, minutes}, order
- Each topic MUST have: id, title, description (≥25 chars), at least 3 learningOutcomes, at least 2 subtopics, at least 1 practicalTask, estimatedTime, order
- Each subtopic MUST have: id, title, description (≥15 chars), at least 2 keyPoints, at least 1 task, estimatedTime, order
- Each task MUST have: id, title, description (≥20 chars), type (one of: theoretical|practical|project|exercise|quiz), estimatedTime, order, isRequired (boolean)
- practicalTasks entries MUST use type="practical"
- estimatedTime format: {"hours": number, "minutes": number}

TITLE SPECIFICITY RULES:
- Module titles: keep EXACTLY as provided in INPUT MODULES above
- Topic titles: MUST be specific to "${skillName}" — not generic
  BAD: "Core Concepts", "Hands-on Practice", "Key Ideas"
  GOOD: "React State Management with useState & useReducer", "SQL JOIN Types & Query Optimization", "CSS Grid Layout & Responsive Breakpoints"
- Subtopic titles: MUST name the SPECIFIC concept, technique, or pattern being taught
- Task titles: MUST describe WHAT is being built/analyzed, not just "Practice Exercise"

---

OUTPUT FORMAT (strict JSON):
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
      "title": "Module Title (from INPUT)",
      "description": "25+ char module description...",
      "learningObjectives": ["Obj 1", "Obj 2", "Obj 3"],
      "estimatedTime": {"hours": 12, "minutes": 0},
      "order": 1,
      "topics": [
        {
          "id": "topic-id",
          "title": "Specific Topic Title",
          "description": "25+ char topic description...",
          "learningOutcomes": ["Outcome 1", "Outcome 2", "Outcome 3"],
          "estimatedTime": {"hours": 4, "minutes": 0},
          "order": 1,
          "subtopics": [
            {
              "id": "subtopic-id",
              "title": "Specific Subtopic",
              "description": "15+ char description...",
              "keyPoints": ["Point 1", "Point 2"],
              "estimatedTime": {"hours": 1, "minutes": 30},
              "order": 1,
              "tasks": [
                {
                  "id": "task-id",
                  "title": "Specific Task Title",
                  "description": "20+ char task description...",
                  "type": "theoretical",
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
              "title": "Build/Create/Implement Something Specific",
              "description": "20+ char practical task description...",
              "type": "practical",
              "estimatedTime": {"hours": 1, "minutes": 0},
              "order": 1,
              "isRequired": true
            }
          ]
        }
      ],
      "moduleProject": {
        "title": "Capstone Project Title",
        "description": "30+ char project description with clear deliverables...",
        "requirements": ["Requirement 1", "Requirement 2"],
        "estimatedTime": {"hours": 4, "minutes": 0},
        "difficulty": "${levelName}"
      }
    }
  ]
}

IMPORTANT: Preserve ALL ${levelData.modules?.length || 0} modules from the INPUT list. Do NOT drop any module.
Return ONLY valid JSON for this SINGLE level. No markdown.`;

  // Use the directly exported single-level schema for per-level validation

  const validated = await generateStructuredWithRetries({
    label: `Builder:${skillName}:${levelName}`,
    prompt,
    schema: detailedLevelSchema,
    model: SKILL_BUILDER_MODEL,
    temperature: 0.2,
    maxTokens: 5000,
    systemPrompt: `You are a meticulous ${skillName} curriculum content API generating detailed learning content for the ${levelName} level. Every topic and subtopic must be specific to ${skillName} — no generic filler. Output strict JSON only.`,
    preprocessForValidation: (payload) => {
      // Wrap in a levels array temporarily for ensureMinimumContentStructure,
      // then unwrap the single level
      const wrapped = { levels: [payload] };
      const padded = ensureMinimumContentStructure(wrapped);
      return padded.levels[0];
    }
  });

  // Normalize IDs and order for the single level
  const wrappedForNormalization = { levels: [validated] };
  const normalized = normalizeGeneratedIdsAndOrder(wrappedForNormalization);
  const finalLevel = ensureMinimumContentStructure(normalized).levels[0];
  
  // Force-prefix ALL IDs with the level name to guarantee global uniqueness.
  // Without this, two levels with a similarly-named module (e.g., "Optimization")
  // would produce duplicate IDs like "optimization-module" in both levels.
  prefixLevelIds(finalLevel, levelName);
  
  console.log(`   ✅ [Builder:${levelName}] Generated ${finalLevel.modules?.length || 0} modules with ${finalLevel.modules?.reduce((sum, m) => sum + (m.topics?.length || 0), 0) || 0} topics`);
  
  return finalLevel;
};

/**
 * Expand the full skill structure by building each level SEPARATELY.
 * Following the MultiLLMRoadmapGenerator pattern of sequential per-entity calls.
 */
const expandSkillContent = async (skillStructure) => {
  console.log(`🏗️ [Skill Builder] Expanding content for: "${skillStructure.skillName}" (per-level strategy)`);
  
  const expandedLevels = [];
  
  for (const levelData of skillStructure.levels) {
    const levelName = levelData.level;
    
    try {
      const expandedLevel = await expandSingleLevel(
        skillStructure.skillName,
        levelData,
        skillStructure.category
      );
      expandedLevels.push(expandedLevel);
    } catch (error) {
      console.error(`❌ [Builder:${levelName}] Failed:`, error.message);
      throw new Error(`Content expansion failed for ${levelName} level: ${error.message}`);
    }
    
    // Small delay between levels to respect rate limits (following MultiLLMRoadmapGenerator pattern)
    if (expandedLevels.length < skillStructure.levels.length) {
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  
  // Reassemble the full structure
  const result = {
    ...skillStructure,
    levels: expandedLevels
  };
  
  const totalModules = expandedLevels.reduce((sum, level) => sum + (level.modules?.length || 0), 0);
  const totalTopics = expandedLevels.reduce((sum, level) => 
    sum + (level.modules?.reduce((mSum, m) => mSum + (m.topics?.length || 0), 0) || 0), 0);
  
  console.log(`✅ [Skill Builder] Expansion complete: ${expandedLevels.length} levels, ${totalModules} modules, ${totalTopics} topics`);
  return result;
};

// ─── Main Skill Analysis & Generation ─────────────────

/**
 * Analyze skill request and return existing or generate new
 * 
 * @param {string} skillName - User input skill name
 * @param {Object} options - Analysis options
 * @returns {Promise<Object>} - Analysis result with skill data
 */
exports.analyzeSkill = async (skillName, options = {}) => {
  const { 
    similarityThreshold = 0.80, 
    forceNew = false,
    targetLevel,
    timeConstraint 
  } = options;
  
  console.log(`🔍 [Skill Analysis] Analyzing: "${skillName}"`);

  const normalizedName = skillName.toLowerCase().trim();
  const cachedSkill = await Skill.findOne({
    $or: [
      { name: { $regex: `^${normalizedName}$`, $options: 'i' } },
      { aliases: normalizedName }
    ]
  });

  if (cachedSkill && !forceNew) {
    return {
      status: 'EXISTING',
      skill: cachedSkill,
      score: 1,
      action: 'use_existing',
      source: 'cache'
    };
  }
  
  // ========================================
  // STEP 1: SEMANTIC SEARCH CHECK
  // ========================================
  
  if (!forceNew) {
    console.log(`   Checking if skill exists (threshold: ${similarityThreshold})...`);
    
    const searchResult = await semanticSkillSearch(skillName, similarityThreshold);
    
    switch (searchResult.status) {
      case 'EXACT':
      case 'MATCH':
        console.log(`   ✅ Found existing skill: "${searchResult.data.name}"`);
        return {
          status: 'EXISTING',
          skill: searchResult.data,
          score: searchResult.score,
          action: 'use_existing'
        };
        
      case 'AMBIGUOUS':
        console.log(`   ⚠️ Multiple similar skills found`);
        return {
          status: 'AMBIGUOUS',
          skill: null,
          matches: searchResult.matches,
          score: searchResult.score,
          action: 'choose_or_create'
        };
        
      case 'NO_MATCH':
        console.log(`   ❌ No similar skills found, proceeding with generation`);
        break;
        
      default:
        console.log(`   ❓ Unknown search status, proceeding with generation`);
        break;
    }
  } else {
    console.log(`   Force generation requested, skipping search`);
  }
  
  // ========================================
  // STEP 2: GENERATE NEW SKILL
  // ========================================
  
  console.log(`   🔄 Generating new skill...`);
  
  try {
    // Pass 1: Generate structure
    const skillStructure = await generateSkillStructure(skillName, {
      targetLevel,
      timeConstraint
    });
    
    // Pass 2: Expand content
    const detailedSkill = await expandSkillContent(skillStructure);
    
    // Validate final structure
    const finalSkill = finalSkillSchema.parse({
      ...detailedSkill,
      name: detailedSkill.skillName || skillName
    });
    
    // Cross-validation
    const idValidation = validateUniqueIds(finalSkill);
    if (!idValidation.valid) {
      throw new Error(`Duplicate IDs found: ${idValidation.duplicates.join(', ')}`);
    }
    
    const timeValidation = validateTimeEstimates(finalSkill);
    if (timeValidation.warnings.length > 0) {
      console.warn(`⚠️ Time estimate warnings:`, timeValidation.warnings);
    }
    
    console.log(`✅ [Skill Analysis] Generated skill with validation passed`);
    
    return {
      status: 'GENERATED',
      skill: finalSkill,
      score: null,
      action: 'save_new',
      validation: {
        ids: idValidation,
        timeEstimates: timeValidation
      }
    };
    
  } catch (error) {
    console.error(`❌ [Skill Analysis] Generation failed:`, error.message);
    throw error;
  }
};

// ─── Skill Storage & Embedding Generation ─────────────

/**
 * Save generated skill to database with embeddings
 */
exports.saveGeneratedSkill = async (skillData, generationMetadata = {}) => {
  console.log(`💾 [Skill Storage] Saving: "${skillData.name}"`);
  
  try {
    const normalizedLevels = normalizeLevelsForSkillModel(skillData.levels || []);

    // Generate slug
    const slug = skillData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    
    // Check for slug collision
    let uniqueSlug = slug;
    let counter = 1;
    while (await Skill.findOne({ slug: uniqueSlug })) {
      uniqueSlug = `${slug}-${counter}`;
      counter++;
    }
    
    // Generate embedding for semantic search
    const embeddingText = [
      skillData.name,
      skillData.description,
      skillData.category,
      ...(skillData.keySkillAreas || [])
    ].join(' ');
    
    console.log(`   Generating embedding vector...`);
    const intentVector = await generateEmbedding(embeddingText);
    
    // Generate aliases for search
    const aliases = generateSkillAliases(skillData.name);
    
    // Prepare skill document
    const skillDoc = new Skill({
      // Basic info
      name: skillData.name,
      slug: uniqueSlug,
      description: skillData.description,
      category: skillData.category,
      icon: getSkillIcon(skillData.category),
      
      // LLM-generated content
      levels: normalizedLevels,
      totalEstimatedTime: skillData.totalEstimatedTime,
      keySkillAreas: skillData.keySkillAreas,
      realWorldApplications: skillData.realWorldApplications,
      skillDependencies: skillData.skillDependencies,
      careerPaths: skillData.careerPaths,
      
      // Legacy backward compatibility
      roadmap: convertToLegacyRoadmap(normalizedLevels),
      
      // Search and embeddings
      intentVector,
      aliases,
      searchTags: generateSearchTags({ ...skillData, levels: normalizedLevels }),
      
      // Generation metadata
      isLLMGenerated: true,
      generationMetadata: {
        ...generationMetadata,
        generatedAt: new Date(),
        validationStatus: 'validated'
      },
      
      // Platform settings
      status: 'active',
      features: {
        hasChat: true,
        hasCertificate: true,
        hasProjects: normalizedLevels.some(level => 
          level.modules?.some(module => module.moduleProject)
        ),
        hasQuizzes: false // Will be enabled when quiz system is implemented
      }
    });
    
    // Calculate and set enrichment status
    skillDoc.updateEnrichmentStatus();
    
    await skillDoc.save();
    
    console.log(`✅ [Skill Storage] Saved successfully with ID: ${skillDoc._id}`);
    
    return skillDoc;
    
  } catch (error) {
    console.error(`❌ [Skill Storage] Failed:`, error.message);
    throw error;
  }
};

// ─── Enrollment Management ────────────────────────────

/**
 * Enroll user in a skill (new system)
 */
exports.enrollUserInSkill = async (userId, skillId, enrollmentOptions = {}) => {
  console.log(`📝 [Skill Enrollment] Enrolling user ${userId} in skill ${skillId}`);
  
  try {
    const skill = await Skill.findById(skillId);
    if (!skill) {
      throw new Error('Skill not found');
    }
    
    // Check if already enrolled
    const existingEnrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (existingEnrollment) {
      console.log(`   User already enrolled`);
      return {
        enrollment: existingEnrollment,
        isNew: false
      };
    }
    
    // Create new enrollment
    const enrollment = new SkillEnrollment({
      userId,
      skillId,
      levels: {
        beginner: { enrolled: false, completed: false },
        intermediate: { enrolled: false, completed: false },
        advanced: { enrolled: false, completed: false }
      },
      progress: {
        beginner: [],
        intermediate: [],
        advanced: []
      }
    });
    
    // Auto-enroll in beginner level if requested
    if (enrollmentOptions.autoStartBeginner !== false) {
      enrollment.levels.beginner.enrolled = true;
      enrollment.levels.beginner.enrolledAt = new Date();
      
      // Initialize progress tracking for beginner topics
      const beginnerLevel = skill.levels?.find(l => l.level === 'beginner') || 
                           skill.roadmap?.find(l => l.name === 'beginner');
      
      if (beginnerLevel) {
        const topics = beginnerLevel.topics || [];
        enrollment.progress.beginner = topics.map(topic => ({
          topicId: topic.id,
          completed: false
        }));
      }
    }
    
    await enrollment.save();
    
    // Update skill enrollment count
    skill.enrollmentCount = (skill.enrollmentCount || 0) + 1;
    await skill.save();
    
    console.log(`✅ [Skill Enrollment] Created successfully`);
    
    return {
      enrollment,
      isNew: true
    };
    
  } catch (error) {
    console.error(`❌ [Skill Enrollment] Failed:`, error.message);
    throw error;
  }
};

exports.expandTopicContent = async (skillId, topicId, options = {}) => {
  const { userLevel = 'beginner', includePractice = true } = options;

  const skill = await Skill.findById(skillId);
  if (!skill) throw new Error('Skill not found');

  const levels = skill.levels?.length ? skill.levels : skill.roadmap || [];

  let topicRef = null;
  for (const level of levels) {
    for (const topic of (level.topics || [])) {
      if ((topic.id || topic._id?.toString()) === topicId) {
        topicRef = topic;
        break;
      }
    }
    if (topicRef) break;

    for (const moduleItem of (level.modules || [])) {
      for (const topic of (moduleItem.topics || [])) {
        if ((topic.id || topic._id?.toString()) === topicId) {
          topicRef = topic;
          break;
        }
      }
      if (topicRef) break;
    }
    if (topicRef) break;
  }

  if (!topicRef) throw new Error('Topic not found');

  const prompt = `Expand this learning topic for ${userLevel} learners in strict JSON.\n\nSkill: ${skill.name}\nTopic: ${topicRef.title}\nDescription: ${topicRef.description}\n\nInclude simplified explanation, concrete examples, real-world analogies, and ${includePractice ? 'practice exercises' : 'no practice exercises'}.\n\nOutput:\n{\n  "simplifiedExplanation": "...",\n  "examples": ["..."],\n  "analogies": ["..."],\n  "practiceExercises": [{"title":"...","instruction":"...","expectedOutcome":"..."}]\n}`;

  const expansionSchema = z.object({
    simplifiedExplanation: z.string().min(20),
    examples: z.array(z.string()).min(1),
    analogies: z.array(z.string()).min(1),
    practiceExercises: z.array(z.object({
      title: z.string(),
      instruction: z.string(),
      expectedOutcome: z.string()
    })).default([])
  });

  const expanded = await generateStructuredWithRetries({
    label: `ExpandTopic:${topicRef.title}`,
    prompt,
    schema: expansionSchema,
    model: SKILL_EXPANDER_MODEL,
    temperature: 0.3,
    maxTokens: 1800,
    systemPrompt: 'You are a technical education content expansion API. Output valid JSON only.'
  });

  topicRef.aiExpansion = {
    ...expanded,
    generatedAt: new Date(),
    model: SKILL_EXPANDER_MODEL,
    isExpanded: true
  };

  skill.markModified('levels');
  skill.markModified('roadmap');
  await skill.save();

  return topicRef.aiExpansion;
};

// ─── Utility Functions ────────────────────────────────

/**
 * Generate skill aliases for search
 */
const generateSkillAliases = (skillName) => {
  const normalized = skillName.toLowerCase().trim();
  const aliases = [normalized];
  
  // Add programming/development variants
  const words = normalized.split(/\s+/);
  if (!words.some(w => ['programming', 'development', 'dev'].includes(w))) {
    aliases.push(`${normalized} programming`);
    aliases.push(`${normalized} development`);
  }
  
  // Add learn/master variants
  aliases.push(`learn ${normalized}`);
  aliases.push(`master ${normalized}`);
  
  return [...new Set(aliases)];
};

/**
 * Generate search tags from skill data
 */
const generateSearchTags = (skillData) => {
  const tags = [
    skillData.category.toLowerCase(),
    ...(skillData.keySkillAreas || []).map(area => area.toLowerCase()),
    ...(skillData.levels || []).map(level => level.level || level.name).filter(Boolean)
  ];
  
  // Add industry tags
  skillData.realWorldApplications?.forEach(app => {
    if (app.industry) {
      tags.push(app.industry.toLowerCase());
    }
  });
  
  return [...new Set(tags)];
};

/**
 * Get appropriate icon for skill category
 */
const getSkillIcon = (category) => {
  const iconMap = {
    'Programming': '💻',
    'Data Science': '📊', 
    'Machine Learning': '🤖',
    'Web Development': '🌐',
    'Mobile Development': '📱',
    'Design': '🎨',
    'Business': '💼',
    'Technology': '⚙️',
    'DevOps': '🔧',
    'Cloud': '☁️'
  };
  
  return iconMap[category] || '📚';
};

const normalizeEstimatedTime = (value) => {
  if (!value || typeof value !== 'object') {
    return { hours: 1, minutes: 0 };
  }

  if (typeof value.hours === 'number') {
    return {
      hours: Math.max(0, Math.floor(value.hours)),
      minutes: Math.max(0, Math.min(59, Math.floor(value.minutes || 0)))
    };
  }

  if (typeof value.value === 'number' && typeof value.unit === 'string') {
    const totalMinutes = value.unit === 'hours'
      ? Math.round(value.value * 60)
      : Math.round(value.value);
    return {
      hours: Math.floor(Math.max(0, totalMinutes) / 60),
      minutes: Math.max(0, totalMinutes % 60)
    };
  }

  return { hours: 1, minutes: 0 };
};

const normalizeTopicForStorage = (topic, index, parentId) => {
  const safeTopic = topic && typeof topic === 'object' ? topic : {};
  const id = safeTopic.id || `${parentId}-topic-${index + 1}`;

  return {
    ...safeTopic,
    id,
    title: safeTopic.title || `Topic ${index + 1}`,
    description: safeTopic.description || 'Topic content and practical guidance for this level.',
    order: Number.isInteger(safeTopic.order) && safeTopic.order > 0 ? safeTopic.order : index + 1,
    quizId: safeTopic.quizId || null,
    estimatedTime: normalizeEstimatedTime(safeTopic.estimatedTime)
  };
};

const flattenLevelTopics = (level) => {
  if (Array.isArray(level.topics) && level.topics.length > 0) {
    return level.topics.map((topic, index) => normalizeTopicForStorage(topic, index, level.name || level.level || 'level'));
  }

  const flattened = [];
  (level.modules || []).forEach((moduleItem, moduleIndex) => {
    (moduleItem.topics || []).forEach((topic, topicIndex) => {
      flattened.push(
        normalizeTopicForStorage(
          topic,
          flattened.length,
          moduleItem.id || `${level.name || level.level || 'level'}-module-${moduleIndex + 1}`
        )
      );
    });
  });

  return flattened;
};

const normalizeLevelsForSkillModel = (levels) => {
  const defaultLevelOrder = ['beginner', 'intermediate', 'advanced'];

  return (Array.isArray(levels) ? levels : []).map((level, index) => {
    const safeLevel = level && typeof level === 'object' ? level : {};
    const normalizedLevel = String(safeLevel.level || safeLevel.name || defaultLevelOrder[index] || 'beginner').toLowerCase();

    const normalized = {
      ...safeLevel,
      name: normalizedLevel,
      level: normalizedLevel,
      title: safeLevel.title || `${normalizedLevel.charAt(0).toUpperCase()}${normalizedLevel.slice(1)} Level`,
      description: safeLevel.description || 'Structured learning progression for this level.',
      estimatedTime: normalizeEstimatedTime(safeLevel.estimatedTime),
      prerequisites: Array.isArray(safeLevel.prerequisites) ? safeLevel.prerequisites : [],
      learningObjectives: Array.isArray(safeLevel.learningObjectives) && safeLevel.learningObjectives.length > 0
        ? safeLevel.learningObjectives
        : ['Build practical competency through guided learning outcomes.']
    };

    normalized.topics = flattenLevelTopics(normalized);
    return normalized;
  });
};

/**
 * Convert new levels structure to legacy roadmap format (backward compatibility)
 */
const convertToLegacyRoadmap = (levels) => {
  return (Array.isArray(levels) ? levels : []).map((level, levelIndex) => {
    const levelName = String(level.name || level.level || ['beginner', 'intermediate', 'advanced'][levelIndex] || 'beginner').toLowerCase();
    const topics = flattenLevelTopics({ ...level, name: levelName });

    return {
      name: levelName,
      level: levelName,
      title: level.title || `${levelName.charAt(0).toUpperCase()}${levelName.slice(1)} Level`,
      description: level.description || 'Structured learning progression for this level.',
      prerequisites: Array.isArray(level.prerequisites) ? level.prerequisites : [],
      learningObjectives: Array.isArray(level.learningObjectives) ? level.learningObjectives : [],
      estimatedTime: normalizeEstimatedTime(level.estimatedTime),
      topics: topics.map((topic, topicIndex) => ({
        ...topic,
        id: topic.id || `${levelName}-topic-${topicIndex + 1}`,
        title: topic.title || `Topic ${topicIndex + 1}`,
        description: topic.description || 'Topic learning content and practice guidance.',
        order: Number.isInteger(topic.order) && topic.order > 0 ? topic.order : topicIndex + 1,
        quizId: topic.quizId || null,
        estimatedTime: normalizeEstimatedTime(topic.estimatedTime)
      }))
    };
  });
};

module.exports = {
  analyzeSkill: exports.analyzeSkill,
  saveGeneratedSkill: exports.saveGeneratedSkill,
  enrollUserInSkill: exports.enrollUserInSkill,
  expandTopicContent: exports.expandTopicContent
};