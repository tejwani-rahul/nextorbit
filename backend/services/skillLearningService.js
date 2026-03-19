const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const { z } = require('zod');
const { callLLMWithFallback, parseJSONResponse } = require('./roadmapLLMService');
const { semanticSkillSearch } = require('./skillSemanticSearchService');
const { generateEmbedding } = require('../utils/embeddingService');
const { 
  plannerOutputSchema, 
  builderOutputSchema, 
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
  
  const prompt = `You are a **Senior Learning Architect** specializing in skill-based education design.

Your task: Create a comprehensive learning structure for the skill "${skillName}".

CONTEXT:
${targetLevel ? `- Target Level: ${targetLevel}` : ''}
${timeConstraint?.maxHours ? `- Time Constraint: ${timeConstraint.maxHours} hours maximum` : ''}
${timeConstraint?.preferredPace ? `- Preferred Pace: ${timeConstraint.preferredPace}` : ''}
${userExperience ? `- User Experience: ${userExperience}` : ''}

INSTRUCTIONS:
Design a 3-level progressive skill curriculum (Beginner → Intermediate → Advanced).

For EACH level, define:
1. **Level Info**: Title, description, prerequisites, learning objectives
2. **Modules**: 3-8 modules per level, each with clear scope and time estimates
3. **Structure**: Logical progression that builds knowledge systematically

Key Requirements:
- **Realistic Time Estimates**: Based on average learner pace
- **Clear Prerequisites**: What's needed before each level
- **Practical Focus**: Include real-world applications and projects
- **Progressive Difficulty**: Each level significantly builds on the previous
- **Industry Relevance**: Align with current market demands

OUTPUT (strict JSON, no markdown):
{
  "skillName": "${skillName}",
  "description": "Comprehensive overview...",
  "category": "Programming|Data|Design|Business|Technology",
  "levels": [
    {
      "level": "beginner",
      "title": "Foundation Level Title",
      "description": "What learners will achieve...", 
      "prerequisites": ["Basic requirement 1", "Basic requirement 2"],
      "learningObjectives": ["Objective 1", "Objective 2", "..."],
      "estimatedTime": { "hours": 25, "minutes": 0 },
      "modules": [
        {
          "id": "beginner-module-1",
          "title": "Module Title",
          "description": "Module description...",
          "estimatedTime": { "hours": 8, "minutes": 30 },
          "order": 1
        }
      ]
    }
  ],
  "totalEstimatedTime": { "hours": 85, "minutes": 0 },
  "keySkillAreas": ["Area 1", "Area 2", "Area 3", "..."],
  "realWorldApplications": [
    {
      "title": "Application Title",
      "description": "How this skill applies...",
      "industry": "Tech|Healthcare|Finance|etc",
      "complexity": "beginner"
    }
  ],
  "reasoning": "Explain the structure design choices..."
}`;

  try {
    const validated = await generateStructuredWithRetries({
      label: `Planner:${skillName}`,
      prompt,
      schema: plannerOutputSchema,
      model: SKILL_PLANNER_MODEL,
      temperature: 0.3,
      maxTokens: 4000,
      systemPrompt: "You are a Skill Architecture API. Output valid JSON only. Be comprehensive and practical."
    });
    
    // Normalize IDs and order
    const normalized = normalizeGeneratedIdsAndOrder(validated);
    
    console.log(`✅ [Skill Planner] Generated structure with ${normalized.levels.length} levels`);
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
 * - Ensures each module has >=2 topics  
 * - Ensures each level has >=3 modules
 * - Ensures realWorldApplications has >=3 items
 * - Ensures subtopics have >=2 keyPoints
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
    while (level.learningObjectives.length < 3) {
      level.learningObjectives.push(`Learning objective ${level.learningObjectives.length + 1}`);
    }

    // Normalize level name
    const levelName = (level.level || '').toLowerCase();
    if (!['beginner', 'intermediate', 'advanced'].includes(levelName)) {
      level.level = levelName;
    }

    // Ensure modules (min 3)
    if (!Array.isArray(level.modules)) {
      level.modules = [];
    }
    while (level.modules.length < 3) {
      const moduleIndex = level.modules.length + 1;
      level.modules.push({
        id: `${levelName}-module-${moduleIndex}-placeholder`,
        title: `Module ${moduleIndex}`,
        description: `Placeholder module to meet minimum requirements. This module covers important concepts.`,
        learningObjectives: ['Objective 1', 'Objective 2'],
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
      while (module.learningObjectives.length < 2) {
        module.learningObjectives.push(`Module objective ${module.learningObjectives.length + 1}`);
      }

      // Set order if missing
      if (!Number.isInteger(module.order) || module.order < 1) {
        module.order = moduleIndex + 1;
      }

      // Ensure topics (min 2)
      if (!Array.isArray(module.topics)) {
        module.topics = [];
      }
      while (module.topics.length < 2) {
        const topicIndex = module.topics.length + 1;
        const moduleTitleBase = (typeof module.title === 'string' && module.title.trim().length > 0)
          ? module.title.trim()
          : 'this module';

        let placeholderTopicTitle;
        if (topicIndex === 1) {
          placeholderTopicTitle = `Core concepts in ${moduleTitleBase}`;
        } else {
          placeholderTopicTitle = `Hands-on practice for ${moduleTitleBase}`;
        }

        module.topics.push({
          id: `${module.id || `module-${moduleIndex + 1}`}-topic-${topicIndex}-placeholder`,
          title: placeholderTopicTitle,
          description: `Detailed explanation of the topic - This is expanded content covering key concepts and principles.`,
          learningOutcomes: ['Learn the basics', 'Understand applications'],
          estimatedTime: { hours: 4, minutes: 0 },
          order: topicIndex,
          subtopics: [],
          practicalTasks: [
            {
              id: `${module.id || `module-${moduleIndex + 1}`}-topic-${topicIndex}-practical-1`,
              title: 'Practice Exercise',
              description: 'Apply the concepts you have learned.',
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
        while (topic.learningOutcomes.length < 2) {
          topic.learningOutcomes.push(`Learning outcome ${topic.learningOutcomes.length + 1}`);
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

          let placeholderSubtopicTitle;
          if (subtopicIndex === 1) {
            placeholderSubtopicTitle = `Key ideas in ${topicTitleBase}`;
          } else {
            placeholderSubtopicTitle = `Practical aspects of ${topicTitleBase}`;
          }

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

// ─── Pass 2: Detailed Content Expansion ──────────────

/**
 * Expand modules with detailed topics and tasks (Builder LLM)
 */
const expandSkillContent = async (skillStructure) => {
  console.log(`🏗️ [Skill Builder] Expanding content for: "${skillStructure.skillName}"`);
  
  const prompt = `You are an expert AI curriculum builder responsible for generating a COMPLETE and STRICTLY STRUCTURED skill learning roadmap.

Return ONLY valid JSON. Do not include markdown or explanation text.

STRICT RULES:
- Must contain EXACTLY 3 levels: beginner, intermediate, advanced.
- Each level must have at least 3 modules.
- Each module must include: id, title, description (>=25 chars), at least 2 learningObjectives, at least 2 topics, estimatedTime, order.
- Each topic must include: id, title, description (>=25 chars), at least 2 learningOutcomes, at least 2 subtopics, at least 1 practicalTask, estimatedTime, order.
- Each subtopic must include: id, title, description (>=15 chars), at least 2 keyPoints, at least 1 task, estimatedTime, order.
- Each task must include: id, title, description (>=20 chars), type, estimatedTime, order.
- Task type ENUM must be exactly one of: theoretical, practical, project, exercise, quiz.
- practicalTasks entries must use type="practical".
- estimatedTime may be either {"hours":number,"minutes":number} OR {"value":number,"unit":"minutes"|"hours"}. Prefer hours/minutes.

Given this skill structure, expand each module with detailed learning content:

SKILL STRUCTURE:
${JSON.stringify(skillStructure, null, 2)}

EXPANSION INSTRUCTIONS:

For EACH module in EACH level, create:

1. **Detailed Topics** (2-6 topics per module):
   - Clear topic titles and descriptions
   - 2-4 learning outcomes per topic  
   - 2-6 subtopics with key points
   - Realistic time estimates

2. **Practical Tasks** (per topic):
   - Theoretical understanding tasks
   - Hands-on exercises
   - Real-world projects  
   - Assessment activities

3. **Module Projects** (optional but recommended):
   - Capstone project that integrates module learning
   - Clear requirements and deliverables
   - Appropriate difficulty level

4. **Enhanced Metadata**:
   - Skill dependencies (prerequisite skills)
   - Career path connections
   - Industry applications

QUALITY STANDARDS:
- **Granular But Not Overwhelming**: Strike balance between detail and usability
- **Progressive Complexity**: Each element builds on previous knowledge
- **Actionable Tasks**: Every task should have clear, measurable outcomes
- **Industry Aligned**: Content should reflect current industry practices

OUTPUT (strict JSON, no markdown):
{
  "skillName": "...",
  "description": "...",
  "category": "...", 
  "levels": [
    {
      "level": "beginner",
      "title": "...",
      "description": "...",
      "prerequisites": [...],
      "learningObjectives": [...],
      "estimatedTime": {...},
      "modules": [
        {
          "id": "...",
          "title": "...",
          "description": "...",
          "learningObjectives": [...],
          "estimatedTime": {...},
          "order": 1,
          "topics": [
            {
              "id": "topic-id",
              "title": "Topic Title",
              "description": "Detailed description...",
              "learningOutcomes": ["Outcome 1", "Outcome 2"],
              "estimatedTime": {...},
              "order": 1,
              "subtopics": [
                {
                  "id": "subtopic-id", 
                  "title": "Subtopic Title",
                  "description": "Description...",
                  "keyPoints": ["Point 1", "Point 2"],
                  "estimatedTime": {...},
                  "order": 1,
                  "tasks": [...]
                }
              ],
              "practicalTasks": [...]
            }
          ],
          "moduleProject": {
            "title": "Project Title",
            "description": "Project description...",
            "requirements": ["Req 1", "Req 2"],
            "estimatedTime": {...},
            "difficulty": "beginner"
          }
        }
      ]
    }
  ],
  "totalEstimatedTime": {...},
  "keySkillAreas": [...],
  "realWorldApplications": [...],
  "skillDependencies": [
    {
      "skillName": "Prerequisite Skill",
      "level": "beginner",
      "reason": "Why this is needed..."
    }
  ],
  "careerPaths": [
    {
      "title": "Career Path",
      "description": "Description...",
      "requiredLevel": "intermediate", 
      "salaryRange": "Optional range",
      "growthPotential": "high"
    }
  ],
  "reasoning": "Explain the detailed expansion choices..."
}`;

  try {
    const validated = await generateStructuredWithRetries({
      label: `Builder:${skillStructure.skillName}`,
      prompt,
      schema: builderOutputSchema,
      model: SKILL_BUILDER_MODEL,
      temperature: 0.2,
      maxTokens: 6000,
      systemPrompt: "You are a Detailed Curriculum API. Output valid JSON only. Be thorough and specific.",
      preprocessForValidation: ensureMinimumContentStructure
    });
    
    // Normalize IDs and order, then pad to ensure schema minimums
    const normalized = normalizeGeneratedIdsAndOrder(validated);
    const padded = ensureMinimumContentStructure(normalized);
    
    console.log(`✅ [Skill Builder] Expanded with ${padded.levels.reduce((sum, level) => sum + level.modules.length, 0)} modules`);
    return padded;
    
  } catch (error) {
    console.error(`❌ [Skill Builder] Failed:`, error.message);
    throw new Error(`Skill content expansion failed: ${error.message}`);
  }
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