const { z } = require('zod');

/**
 * Skill Learning Zod Schemas
 * 
 * Two schemas for the 2-pass LLM pipeline:
 * 1. plannerOutputSchema — validates Pass 1 (high-level structure generation)
 * 2. builderOutputSchema — validates Pass 2 (detailed content expansion)
 * 3. finalSkillSchema — validates the merged result before DB save
 * 
 * Following the same architectural patterns as Career Configuration
 */

// ─── Shared Primitives ───────────────────────────────

const nonEmptyString = z.string().min(1, 'Must be a non-empty string');

const difficultyLevel = z.preprocess(
  (value) => (typeof value === 'string' ? value.toLowerCase() : value),
  z.enum(['beginner', 'intermediate', 'advanced'])
);

const estimatedTimeSchema = z
  .union([
    z.object({
      hours: z.number().min(0).max(200, 'Unrealistic time estimate'),
      minutes: z.number().min(0).max(59).optional().default(0)
    }),
    z.object({
      value: z.number().min(0),
      unit: z.enum(['minutes', 'hours'])
    })
  ])
  .transform((value) => {
    if ('hours' in value) {
      return {
        hours: value.hours,
        minutes: value.minutes ?? 0
      };
    }

    const totalMinutes = value.unit === 'hours'
      ? Math.round(value.value * 60)
      : Math.round(value.value);

    return {
      hours: Math.floor(totalMinutes / 60),
      minutes: totalMinutes % 60
    };
  })
  .pipe(
    z.object({
      hours: z.number().min(0).max(200, 'Unrealistic time estimate'),
      minutes: z.number().min(0).max(59)
    })
  );

const topicBlueprintSchema = z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  description: z.string().optional().default('').transform(() => ''),
  estimatedTime: estimatedTimeSchema.optional(),
  order: z.number().min(1)
});

// ─── Pass 1: Planner Output ─────────────────────────
// What the "Skill Planner" LLM returns (high-level structure)

const levelStructureSchema = z.object({
  level: difficultyLevel,
  title: nonEmptyString,
  description: z.string().min(8, 'Level description must be at least 8 characters'),
  prerequisites: z.array(nonEmptyString).optional().default([]),
  learningObjectives: z.array(nonEmptyString).optional().default([]),
  learningFlow: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  modules: z.array(z.object({
    id: nonEmptyString,
    title: nonEmptyString,
    description: z.string().optional().default('').transform(() => ''),
    estimatedTime: estimatedTimeSchema,
    order: z.number().min(1),
    topicBlueprints: z.array(topicBlueprintSchema).optional().default([])
  })).min(2, 'Each level must have at least 2 modules')
});

const plannerOutputSchema = z.object({
  skillName: nonEmptyString,
  description: z.string().min(15, 'Skill description must be at least 15 characters'),
  category: nonEmptyString,
  
  levels: z.array(levelStructureSchema)
    .length(3, 'Must define exactly 3 levels: beginner, intermediate, advanced')
    .refine(
      (levels) => {
        const levelNames = levels.map(l => l.level);
        return levelNames.includes('beginner') && 
               levelNames.includes('intermediate') && 
               levelNames.includes('advanced');
      },
      { message: 'Must include beginner, intermediate, and advanced levels' }
    ),

  totalEstimatedTime: estimatedTimeSchema,
  
  keySkillAreas: z.array(nonEmptyString)
    .min(3, 'Must identify at least 3 key skill areas'),

  realWorldApplications: z.array(z.object({
    title: nonEmptyString,
    description: z.string().min(15),
    industry: nonEmptyString.optional(),
    complexity: difficultyLevel
  })).min(3, 'Must provide at least 3 real-world applications'),

  reasoning: z.string().min(30, 'Reasoning must explain the skill structure choices')
}).passthrough();

// ─── Pass 2: Builder Output ──────────────────────────
// What the "Skill Builder" LLM returns (detailed expansion)

const normalizeTitleToken = (value) => {
  if (typeof value !== 'string') return '';
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\b(in|for|with|and|of|the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const broadTaxonomyTopicPattern = /\b(data\s*types?|operators?|collections?|status\s*codes?|error\s*codes?|selectors?|properties|events?|hooks?)\b/i;
const taxonomyTopicPattern = /\b(types?|famil(?:y|ies)|variants?|categories|operators?|collections?|protocols?|models?|metrics|loss\s*functions?|optimizers?|architectures?|status\s*codes?|error\s*codes?|selectors?|properties|events?|hooks?)\b/i;

const isBroadTaxonomyTopic = (topicTitle) => broadTaxonomyTopicPattern.test(topicTitle || '');
const isTaxonomyTopic = (topicTitle) => taxonomyTopicPattern.test(topicTitle || '');

const expectedMinimumUnitsForTopic = (topicTitle) => {
  if (isBroadTaxonomyTopic(topicTitle)) return 6;
  if (isTaxonomyTopic(topicTitle)) return 4;
  return 2;
};

const taskSchema = z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  description: z.string().min(8),
  type: z.enum(['theoretical', 'practical', 'project', 'exercise', 'quiz']),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1),
  isRequired: z.boolean().default(true),
  prerequisites: z.array(nonEmptyString).optional().default([])
});

const subtopicSchema = z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  description: z.string().optional().default(''),
  keyPoints: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1),
  tasks: z.array(taskSchema).optional().default([])
}).transform((subtopic) => ({
  ...subtopic,
  // Units are title-first. We intentionally normalize these to prevent
  // verbose boilerplate text from being stored on each unit.
  description: '',
  keyPoints: []
}));

const topicSchema = z.preprocess((rawTopic) => {
  if (!rawTopic || typeof rawTopic !== 'object' || Array.isArray(rawTopic)) {
    return rawTopic;
  }

  const normalizedTopic = { ...rawTopic };

  // Accept both `units` and `subtopics` from LLM output.
  // Internally we store units under `subtopics` for backward compatibility.
  if (!Array.isArray(normalizedTopic.subtopics) && Array.isArray(normalizedTopic.units)) {
    normalizedTopic.subtopics = normalizedTopic.units;
  }

  return normalizedTopic;
}, z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  description: z.string().optional().default('').transform(() => ''),
  learningOutcomes: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1),
  subtopics: z.array(subtopicSchema)
    .min(1, 'Each topic must have at least 1 unit'),
  practicalTasks: z.array(taskSchema).optional().default([])
}).superRefine((topic, ctx) => {
  const minimumUnits = expectedMinimumUnitsForTopic(topic.title);
  if (topic.subtopics.length < minimumUnits) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['subtopics'],
      message: `Topic "${topic.title}" is under-detailed: expected at least ${minimumUnits} units, received ${topic.subtopics.length}.`
    });
  }

  const normalizedTopicTitle = normalizeTitleToken(topic.title);
  const normalizedUnitTitles = topic.subtopics
    .map((subtopic) => normalizeTitleToken(subtopic.title))
    .filter(Boolean);

  const duplicateUnitTitles = normalizedUnitTitles.filter(
    (value, index, arr) => arr.indexOf(value) !== index
  );

  if (duplicateUnitTitles.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['subtopics'],
      message: `Topic "${topic.title}" contains duplicate unit titles. Each unit must represent a distinct teachable concept.`
    });
  }

  const topicEchoUnits = normalizedUnitTitles.filter(
    (unitTitle) => unitTitle === normalizedTopicTitle
  );

  if (topicEchoUnits.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['subtopics'],
      message: `Topic "${topic.title}" has units that repeat the topic title instead of specific concepts.`
    });
  }
}));

const placeholderRequirementPattern = /^(req(uirement)?\s*\d+|tbd|todo|n\/a|placeholder)$/i;

const moduleSchema = z.object({
  id: nonEmptyString,
  title: nonEmptyString,
  description: z.string().optional().default('').transform(() => ''),
  learningObjectives: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1),
  topics: z.array(topicSchema)
    .min(1, 'Each module must have at least 1 topic'),
  moduleProject: z.object({
    title: nonEmptyString,
    description: z.string().min(12),
    requirements: z.array(nonEmptyString)
      .min(3, 'Module project must include at least 3 concrete requirements'),
    estimatedTime: estimatedTimeSchema,
    difficulty: difficultyLevel
  })
}).superRefine((moduleItem, ctx) => {
  const placeholderRequirements = (moduleItem.moduleProject?.requirements || []).filter(
    (requirement) => placeholderRequirementPattern.test(String(requirement).trim())
  );

  if (placeholderRequirements.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['moduleProject', 'requirements'],
      message: `Module "${moduleItem.title}" contains placeholder project requirements. Replace them with concrete deliverables.`
    });
  }
});

const detailedLevelSchema = z.object({
  level: difficultyLevel,
  title: nonEmptyString,
  description: z.string().min(8),
  prerequisites: z.array(nonEmptyString).default([]),
  learningObjectives: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  modules: z.array(moduleSchema).min(2),
  levelAssessment: z.object({
    type: z.enum(['quiz', 'project', 'mixed']),
    description: z.string().min(12),
    passingScore: z.number().min(60).max(100).default(70),
    estimatedTime: estimatedTimeSchema
  }).optional()
});

const builderOutputSchema = z.object({
  skillName: nonEmptyString,
  description: z.string().min(15),
  category: nonEmptyString,
  
  levels: z.array(detailedLevelSchema).length(3),
  
  totalEstimatedTime: estimatedTimeSchema,
  keySkillAreas: z.array(nonEmptyString).min(3),
  
  realWorldApplications: z.array(z.object({
    title: nonEmptyString,
    description: z.string().min(15),
    industry: nonEmptyString.optional(),
    complexity: difficultyLevel
  })).min(3),

  skillDependencies: z.array(z.object({
    skillName: nonEmptyString,
    level: difficultyLevel,
    reason: z.string().min(10)
  })).optional().default([]),

  careerPaths: z.array(z.object({
    title: nonEmptyString,
    description: z.string().min(20),
    requiredLevel: difficultyLevel,
    salaryRange: z.string().optional(),
    growthPotential: z.enum(['low', 'medium', 'high']).optional()
  })).optional().default([]),

  reasoning: z.string().min(30)
}).passthrough();

// ─── Final Skill Schema (merged, before DB save) ─────

const finalSkillSchema = z.object({
  name: nonEmptyString,
  description: z.string().min(15),
  category: nonEmptyString,
  levels: z.array(detailedLevelSchema).length(3),
  totalEstimatedTime: estimatedTimeSchema,
  keySkillAreas: z.array(nonEmptyString).min(3),
  realWorldApplications: z.array(z.object({
    title: nonEmptyString,
    description: z.string().min(15),
    industry: nonEmptyString.optional(),
    complexity: difficultyLevel
  })).min(3),
  skillDependencies: z.array(z.object({
    skillName: nonEmptyString,
    level: difficultyLevel,
    reason: z.string().min(10)
  })).default([]),
  careerPaths: z.array(z.object({
    title: nonEmptyString,
    description: z.string().min(20),
    requiredLevel: difficultyLevel,
    salaryRange: z.string().optional(),
    growthPotential: z.enum(['low', 'medium', 'high']).optional()
  })).default([]),
  // Embedding fields for semantic search
  intentVector: z.array(z.number()).optional(),
  searchTags: z.array(nonEmptyString).optional().default([]),
  aliases: z.array(nonEmptyString).optional().default([])
});

// ─── Cross-Validation Helpers ────────────────────────

/**
 * Validates that all module/topic/subtopic IDs are unique within the skill
 */
function validateUniqueIds(skill) {
  const allIds = [];
  
  skill.levels.forEach(level => {
    level.modules.forEach(module => {
      allIds.push(module.id);
      module.topics.forEach(topic => {
        allIds.push(topic.id);
        topic.subtopics.forEach(subtopic => {
          allIds.push(subtopic.id);
          subtopic.tasks.forEach(task => {
            allIds.push(task.id);
          });
        });
        topic.practicalTasks.forEach(task => {
          allIds.push(task.id);
        });
      });
    });
  });

  const uniqueIds = new Set(allIds);
  const duplicates = allIds.filter((id, index) => allIds.indexOf(id) !== index);
  
  return {
    valid: uniqueIds.size === allIds.length,
    duplicates: [...new Set(duplicates)]
  };
}

/**
 * Validates time estimates are reasonable
 */
function validateTimeEstimates(skill) {
  let totalCalculatedHours = 0;
  const warnings = [];
  
  skill.levels.forEach(level => {
    let levelHours = 0;
    level.modules.forEach(module => {
      let moduleHours = 0;
      module.topics.forEach(topic => {
        moduleHours += topic.estimatedTime.hours;
        topic.subtopics.forEach(subtopic => {
          moduleHours += subtopic.estimatedTime.hours;
        });
      });
      
      if (Math.abs(moduleHours - module.estimatedTime.hours) > module.estimatedTime.hours * 0.2) {
        warnings.push(`Module "${module.title}" time estimate inconsistent with topic totals`);
      }
      
      levelHours += moduleHours;
    });
    
    if (Math.abs(levelHours - level.estimatedTime.hours) > level.estimatedTime.hours * 0.2) {
      warnings.push(`Level "${level.level}" time estimate inconsistent with module totals`);
    }
    
    totalCalculatedHours += levelHours;
  });

  if (Math.abs(totalCalculatedHours - skill.totalEstimatedTime.hours) > skill.totalEstimatedTime.hours * 0.15) {
    warnings.push('Total skill time estimate inconsistent with level totals');
  }
  
  return {
    valid: warnings.length === 0,
    warnings,
    calculatedTotal: totalCalculatedHours
  };
}

// ─── Request Validation ──────────────────────────────

const skillAnalysisRequestSchema = z.object({
  skillName: z.string()
    .min(2, 'Skill name must be at least 2 characters')
    .max(100, 'Skill name too long')
    .transform(s => s.trim()),
  similarityThreshold: z.number()
    .min(0.5, 'Threshold too low')
    .max(1.0, 'Invalid threshold')
    .optional()
    .default(0.80),
  forceNew: z.boolean().optional().default(false),
  targetLevel: difficultyLevel.optional(),
  userExperience: z.string().min(2).max(1000).optional(),
  timeConstraint: z.object({
    maxHours: z.number().min(1).max(500).optional(),
    preferredPace: z.enum(['slow', 'moderate', 'intensive']).optional()
  }).optional()
});

const skillEnrollmentRequestSchema = z.object({
  skillId: z.string().min(1, 'Skill ID required'),
  targetLevel: difficultyLevel.optional(),
  learningGoals: z.array(nonEmptyString).optional().default([]),
  timeCommitment: z.object({
    hoursPerWeek: z.number().min(1).max(40).optional(),
    preferredDays: z.array(z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'])).optional()
  }).optional()
});

module.exports = {
  plannerOutputSchema,
  builderOutputSchema, 
  detailedLevelSchema,
  finalSkillSchema,
  skillAnalysisRequestSchema,
  skillEnrollmentRequestSchema,
  validateUniqueIds,
  validateTimeEstimates
};