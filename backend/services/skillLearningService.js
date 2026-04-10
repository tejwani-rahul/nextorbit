const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const { z } = require('zod');
const { semanticSkillSearch } = require('./skillSemanticSearchService');
const { generateEmbedding } = require('../utils/embeddingService');
const { runSkillRoadmapPipeline } = require('./skillLearning/roadmapPipeline');
const {
  SKILL_EXPANDER_MODEL,
  generateStructuredWithRetries,
} = require('./skillLearning/generationUtils');

const escapeRegexLiteral = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function findSkillByNameCaseInsensitive(skillName) {
  const normalizedName = String(skillName || '').trim();
  if (!normalizedName) return null;

  return Skill.findOne({
    name: {
      $regex: `^${escapeRegexLiteral(normalizedName)}$`,
      $options: 'i',
    },
  });
}

function isDuplicateKeyError(error) {
  return Number(error?.code) === 11000;
}

/**
 * Skill Learning Service
 *
 * Architecture
 * 1. Planner Layer: high-level levels/modules/topic flow
 * 2. Learning Layer: detailed expansion for beginner/intermediate/advanced
 * 3. Validation Pipeline: schema + id/time consistency checks
 * 4. Storage Layer: persistence + embeddings + legacy compatibility
 */

// -----------------------------------------------------------------------------
// Main Analysis and Generation
// -----------------------------------------------------------------------------

exports.analyzeSkill = async (skillName, options = {}) => {
  const {
    similarityThreshold = 0.8,
    forceNew = false,
    targetLevel,
    timeConstraint,
    userExperience,
  } = options;

  console.log(`[Skill Analysis] Analyzing: "${skillName}"`);

  const normalizedName = String(skillName || '').toLowerCase().trim();
  const escapedNormalizedName = escapeRegexLiteral(normalizedName);
  const cachedSkill = await Skill.findOne({
    $or: [
      { name: { $regex: `^${escapedNormalizedName}$`, $options: 'i' } },
      { aliases: normalizedName },
    ],
  });

  if (cachedSkill && !forceNew) {
    return {
      status: 'EXISTING',
      skill: cachedSkill,
      score: 1,
      action: 'use_existing',
      source: 'cache',
    };
  }

  if (!forceNew) {
    console.log(`   Checking semantic matches (threshold: ${similarityThreshold})...`);

    const searchResult = await semanticSkillSearch(skillName, similarityThreshold);

    switch (searchResult.status) {
      case 'EXACT':
      case 'MATCH':
        console.log(`   Found existing skill: "${searchResult.data.name}"`);
        return {
          status: 'EXISTING',
          skill: searchResult.data,
          score: searchResult.score,
          action: 'use_existing',
        };
      case 'AMBIGUOUS':
        console.log('   Multiple similar skills found');
        return {
          status: 'AMBIGUOUS',
          skill: null,
          matches: searchResult.matches,
          score: searchResult.score,
          action: 'choose_or_create',
        };
      case 'NO_MATCH':
      default:
        console.log('   No strong match found, proceeding with generation');
        break;
    }
  } else {
    console.log('   forceNew=true, skipping semantic search');
  }

  try {
    const { finalSkill, validation } = await runSkillRoadmapPipeline(skillName, {
      targetLevel,
      timeConstraint,
      userExperience,
    });

    console.log('[Skill Analysis] Generation and validation succeeded');

    return {
      status: 'GENERATED',
      skill: finalSkill,
      score: null,
      action: 'save_new',
      validation,
    };
  } catch (error) {
    console.error('[Skill Analysis] Generation failed:', error.message);
    throw error;
  }
};

// -----------------------------------------------------------------------------
// Storage and Embedding
// -----------------------------------------------------------------------------

exports.saveGeneratedSkill = async (skillData, generationMetadata = {}) => {
  const canonicalName = String(skillData?.name || skillData?.skillName || '').trim();
  let uniqueSlug = null;

  console.log(`[Skill Storage] Saving: "${canonicalName || skillData?.name || 'unknown'}"`);

  try {
    if (!canonicalName) {
      throw new Error('Skill name is required for persistence');
    }

    const existingSkill = await findSkillByNameCaseInsensitive(canonicalName);
    if (existingSkill) {
      return existingSkill;
    }

    const normalizedSkillData = {
      ...skillData,
      name: canonicalName,
    };

    const normalizedLevels = normalizeLevelsForSkillModel((skillData && skillData.levels) || []);

    const slug = canonicalName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    uniqueSlug = slug;
    let counter = 1;
    while (await Skill.findOne({ slug: uniqueSlug })) {
      uniqueSlug = `${slug}-${counter}`;
      counter += 1;
    }

    const embeddingText = canonicalName;
    if (!embeddingText) {
      throw new Error('Skill name is required for embedding generation');
    }

    // Use only the canonical skill name for intent embedding.
    console.log('   Generating embedding vector (skill name only)...');
    const intentVector = await generateEmbedding(embeddingText);

    const aliases = generateSkillAliases(canonicalName);

    const skillDoc = new Skill({
      name: canonicalName,
      slug: uniqueSlug,
      description: normalizedSkillData.description,
      category: normalizedSkillData.category,
      icon: getSkillIcon(normalizedSkillData.category),

      levels: normalizedLevels,
      totalEstimatedTime: normalizedSkillData.totalEstimatedTime,
      keySkillAreas: normalizedSkillData.keySkillAreas,
      realWorldApplications: normalizedSkillData.realWorldApplications,
      skillDependencies: normalizedSkillData.skillDependencies,
      careerPaths: normalizedSkillData.careerPaths,

      roadmap: convertToLegacyRoadmap(normalizedLevels),

      intentVector,
      aliases,
      searchTags: generateSearchTags({ ...normalizedSkillData, levels: normalizedLevels }),

      isLLMGenerated: true,
      generationMetadata: {
        ...generationMetadata,
        generatedAt: new Date(),
        validationStatus: 'validated',
      },

      status: 'active',
      features: {
        hasChat: true,
        hasCertificate: true,
        hasProjects: normalizedLevels.some((level) =>
          level.modules?.some((moduleItem) => moduleItem.moduleProject)
        ),
        hasQuizzes: false,
      },
    });

    skillDoc.updateEnrichmentStatus();

    await skillDoc.save();

    console.log(`[Skill Storage] Saved successfully with ID: ${skillDoc._id}`);

    return skillDoc;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const byName = await findSkillByNameCaseInsensitive(canonicalName);
      if (byName) {
        return byName;
      }

      if (uniqueSlug) {
        const bySlug = await Skill.findOne({ slug: uniqueSlug });
        if (bySlug) {
          return bySlug;
        }
      }
    }

    console.error('[Skill Storage] Failed:', error.message);
    throw error;
  }
};

// -----------------------------------------------------------------------------
// Enrollment Management
// -----------------------------------------------------------------------------

exports.enrollUserInSkill = async (userId, skillId, enrollmentOptions = {}) => {
  console.log(`[Skill Enrollment] Enrolling user ${userId} in skill ${skillId}`);

  try {
    const skill = await Skill.findById(skillId);
    if (!skill) {
      throw new Error('Skill not found');
    }

    const existingEnrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (existingEnrollment) {
      return {
        enrollment: existingEnrollment,
        isNew: false,
      };
    }

    const enrollment = new SkillEnrollment({
      userId,
      skillId,
      levels: {
        beginner: { enrolled: false, completed: false },
        intermediate: { enrolled: false, completed: false },
        advanced: { enrolled: false, completed: false },
      },
      progress: {
        beginner: [],
        intermediate: [],
        advanced: [],
      },
    });

    if (enrollmentOptions.autoStartBeginner !== false) {
      enrollment.levels.beginner.enrolled = true;
      enrollment.levels.beginner.enrolledAt = new Date();

      const beginnerLevel =
        skill.levels?.find((l) => l.level === 'beginner') ||
        skill.roadmap?.find((l) => l.name === 'beginner');

      if (beginnerLevel) {
        const topics = beginnerLevel.topics || [];
        enrollment.progress.beginner = topics.map((topic) => ({
          topicId: topic.id,
          completed: false,
        }));
      }
    }

    await enrollment.save();

    skill.enrollmentCount = (skill.enrollmentCount || 0) + 1;
    await skill.save();

    return {
      enrollment,
      isNew: true,
    };
  } catch (error) {
    console.error('[Skill Enrollment] Failed:', error.message);
    throw error;
  }
};

// -----------------------------------------------------------------------------
// Topic Expansion
// -----------------------------------------------------------------------------

exports.expandTopicContent = async (skillId, topicId, options = {}) => {
  const { userLevel = 'beginner', includePractice = true } = options;

  const skill = await Skill.findById(skillId);
  if (!skill) throw new Error('Skill not found');

  const topicRef = findTopicById(skill, topicId);
  if (!topicRef) throw new Error('Topic not found');

  const prompt = `Expand this learning topic for ${userLevel} learners in strict JSON.\n\nSkill: ${skill.name}\nTopic: ${topicRef.title}\nDescription: ${topicRef.description}\n\nInclude simplified explanation, concrete examples, real-world analogies, and ${includePractice ? 'practice exercises' : 'no practice exercises'}.\n\nOutput:\n{\n  "simplifiedExplanation": "...",\n  "examples": ["..."],\n  "analogies": ["..."],\n  "practiceExercises": [{"title":"...","instruction":"...","expectedOutcome":"..."}]\n}`;

  const expansionSchema = z.object({
    simplifiedExplanation: z.string().min(20),
    examples: z.array(z.string()).min(1),
    analogies: z.array(z.string()).min(1),
    practiceExercises: z
      .array(
        z.object({
          title: z.string(),
          instruction: z.string(),
          expectedOutcome: z.string(),
        })
      )
      .default([]),
  });

  const expanded = await generateStructuredWithRetries({
    label: `ExpandTopic:${topicRef.title}`,
    prompt,
    schema: expansionSchema,
    model: SKILL_EXPANDER_MODEL,
    temperature: 0.3,
    maxTokens: 1800,
    systemPrompt: 'You are a technical education content expansion API. Output valid JSON only.',
  });

  topicRef.aiExpansion = {
    ...expanded,
    generatedAt: new Date(),
    model: SKILL_EXPANDER_MODEL,
    isExpanded: true,
  };

  skill.markModified('levels');
  skill.markModified('roadmap');
  await skill.save();

  return topicRef.aiExpansion;
};

// -----------------------------------------------------------------------------
// Utility Functions
// -----------------------------------------------------------------------------

function findTopicById(skill, topicId) {
  const levels = skill.levels?.length ? skill.levels : skill.roadmap || [];

  for (const level of levels) {
    for (const topic of level.topics || []) {
      if ((topic.id || topic._id?.toString()) === topicId) {
        return topic;
      }
    }

    for (const moduleItem of level.modules || []) {
      for (const topic of moduleItem.topics || []) {
        if ((topic.id || topic._id?.toString()) === topicId) {
          return topic;
        }
      }
    }
  }

  return null;
}

const generateSkillAliases = (skillName) => {
  const normalized = String(skillName || '').toLowerCase().trim();
  const aliases = [normalized];

  const words = normalized.split(/\s+/);
  if (!words.some((word) => ['programming', 'development', 'dev'].includes(word))) {
    aliases.push(`${normalized} programming`);
    aliases.push(`${normalized} development`);
  }

  aliases.push(`learn ${normalized}`);
  aliases.push(`master ${normalized}`);

  return [...new Set(aliases)];
};

const generateSearchTags = (skillData) => {
  const tags = [
    String(skillData.category || '').toLowerCase(),
    ...(skillData.keySkillAreas || []).map((area) => String(area).toLowerCase()),
    ...(skillData.levels || []).map((level) => level.level || level.name).filter(Boolean),
  ];

  skillData.realWorldApplications?.forEach((app) => {
    if (app.industry) {
      tags.push(String(app.industry).toLowerCase());
    }
  });

  return [...new Set(tags.filter(Boolean))];
};

const getSkillIcon = (category) => {
  const iconMap = {
    Programming: '💻',
    'Data Science': '📊',
    'Machine Learning': '🤖',
    'Web Development': '🌐',
    'Mobile Development': '📱',
    Design: '🎨',
    Business: '💼',
    Technology: '⚙️',
    DevOps: '🔧',
    Cloud: '☁️',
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
      minutes: Math.max(0, Math.min(59, Math.floor(value.minutes || 0))),
    };
  }

  if (typeof value.value === 'number' && typeof value.unit === 'string') {
    const totalMinutes = value.unit === 'hours'
      ? Math.round(value.value * 60)
      : Math.round(value.value);

    return {
      hours: Math.floor(Math.max(0, totalMinutes) / 60),
      minutes: Math.max(0, totalMinutes % 60),
    };
  }

  return { hours: 1, minutes: 0 };
};

const normalizeTopicForStorage = (topic, index, parentId) => {
  const safeTopic = topic && typeof topic === 'object' ? topic : {};
  const id = safeTopic.id || `${parentId}-topic-${index + 1}`;
  const description = typeof safeTopic.description === 'string' ? safeTopic.description : '';

  return {
    ...safeTopic,
    id,
    title: safeTopic.title || `Topic ${index + 1}`,
    description,
    order: Number.isInteger(safeTopic.order) && safeTopic.order > 0 ? safeTopic.order : index + 1,
    quizId: safeTopic.quizId || null,
    estimatedTime: normalizeEstimatedTime(safeTopic.estimatedTime),
  };
};

const flattenLevelTopics = (level) => {
  if (Array.isArray(level.topics) && level.topics.length > 0) {
    return level.topics.map((topic, index) =>
      normalizeTopicForStorage(topic, index, level.name || level.level || 'level')
    );
  }

  const flattened = [];

  (level.modules || []).forEach((moduleItem, moduleIndex) => {
    (moduleItem.topics || []).forEach((topic) => {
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
    const normalizedLevel = String(
      safeLevel.level || safeLevel.name || defaultLevelOrder[index] || 'beginner'
    ).toLowerCase();

    const normalized = {
      ...safeLevel,
      name: normalizedLevel,
      level: normalizedLevel,
      title: safeLevel.title || `${normalizedLevel.charAt(0).toUpperCase()}${normalizedLevel.slice(1)} Level`,
      description: safeLevel.description || 'Structured learning progression for this level.',
      estimatedTime: normalizeEstimatedTime(safeLevel.estimatedTime),
      prerequisites: Array.isArray(safeLevel.prerequisites) ? safeLevel.prerequisites : [],
      learningObjectives: Array.isArray(safeLevel.learningObjectives)
        ? safeLevel.learningObjectives
        : [],
    };

    if (Array.isArray(normalized.modules) && normalized.modules.length > 0) {
      normalized.modules = normalized.modules.map((mod, moduleIndex) => ({
        ...mod,
        description: typeof mod?.description === 'string' ? mod.description : '',
        topics: (mod.topics || []).map((topic, topicIndex) => ({
          ...normalizeTopicForStorage(topic, topicIndex, mod.id || `module-${moduleIndex + 1}`),
          subtopics: Array.isArray(topic.subtopics) ? topic.subtopics : [],
          practicalTasks: Array.isArray(topic.practicalTasks) ? topic.practicalTasks : [],
          learningOutcomes: Array.isArray(topic.learningOutcomes) ? topic.learningOutcomes : [],
        })),
      }));
    }

    normalized.topics = flattenLevelTopics(normalized);
    return normalized;
  });
};

const convertToLegacyRoadmap = (levels) => {
  return (Array.isArray(levels) ? levels : []).map((level, levelIndex) => {
    const levelName = String(
      level.name || level.level || ['beginner', 'intermediate', 'advanced'][levelIndex] || 'beginner'
    ).toLowerCase();

    const topics = flattenLevelTopics({ ...level, name: levelName });
    const modules = Array.isArray(level.modules) ? level.modules : [];

    return {
      name: levelName,
      level: levelName,
      title: level.title || `${levelName.charAt(0).toUpperCase()}${levelName.slice(1)} Level`,
      description: level.description || 'Structured learning progression for this level.',
      prerequisites: Array.isArray(level.prerequisites) ? level.prerequisites : [],
      learningObjectives: Array.isArray(level.learningObjectives) ? level.learningObjectives : [],
      estimatedTime: normalizeEstimatedTime(level.estimatedTime),
      modules,
      topics: topics.map((topic, topicIndex) => ({
        ...topic,
        id: topic.id || `${levelName}-topic-${topicIndex + 1}`,
        title: topic.title || `Topic ${topicIndex + 1}`,
        description: typeof topic.description === 'string' ? topic.description : '',
        order: Number.isInteger(topic.order) && topic.order > 0 ? topic.order : topicIndex + 1,
        quizId: topic.quizId || null,
        estimatedTime: normalizeEstimatedTime(topic.estimatedTime),
      })),
    };
  });
};

module.exports = {
  analyzeSkill: exports.analyzeSkill,
  saveGeneratedSkill: exports.saveGeneratedSkill,
  enrollUserInSkill: exports.enrollUserInSkill,
  expandTopicContent: exports.expandTopicContent,
};
