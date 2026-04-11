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
  id: nonEmptyString.optional(),
  title: nonEmptyString,
  estimatedTime: estimatedTimeSchema.optional(),
  order: z.number().min(1).optional()
});

// ─── Pass 1: Planner Output ─────────────────────────
// What the "Skill Planner" LLM returns (high-level structure)

const moduleProjectSchema = z.object({
  title: nonEmptyString,
  description: z.string().min(12),
  requirements: z.array(nonEmptyString)
    .min(3, 'Module project must include at least 3 concrete requirements'),
  estimatedTime: estimatedTimeSchema,
  difficulty: difficultyLevel
});

const levelStructureSchema = z.object({
  level: difficultyLevel,
  title: nonEmptyString,
  description: z.string().min(8, 'Level description must be at least 8 characters'),
  prerequisites: z.array(nonEmptyString).optional().default([]),
  learningObjectives: z.array(nonEmptyString).optional().default([]),
  learningFlow: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  modules: z.array(z.object({
    id: nonEmptyString.optional(),
    title: nonEmptyString,
    estimatedTime: estimatedTimeSchema,
    order: z.number().min(1).optional(),
    topicBlueprints: z.array(topicBlueprintSchema).min(2, 'Each module must plan at least 2 topics'),
    moduleProject: moduleProjectSchema.optional()
  })).min(3, 'Each level must have at least 3 modules')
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


const taskSchema = z.object({
  id: nonEmptyString.optional(),
  title: nonEmptyString,
  description: z.string().min(8),
  type: z.enum(['theoretical', 'practical', 'project', 'exercise', 'quiz']),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1).optional(),
  isRequired: z.boolean().default(true),
  prerequisites: z.array(nonEmptyString).optional().default([])
});

const subtopicSchema = z.object({
  id: nonEmptyString.optional(),
  title: nonEmptyString,
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1).optional(),
  tasks: z.array(taskSchema).optional().default([])
});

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
  id: nonEmptyString.optional(),
  title: nonEmptyString,
  learningOutcomes: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1).optional(),
  subtopics: z.array(subtopicSchema)
    .min(1, 'Each topic must have at least 1 unit'),
  practicalTasks: z.array(taskSchema).optional().default([])
}).superRefine((topic, ctx) => {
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

}));

const placeholderRequirementPattern = /^(req(uirement)?\s*\d+|tbd|todo|n\/a|placeholder)$/i;

const moduleSchema = z.object({
  id: nonEmptyString.optional(),
  title: nonEmptyString,
  learningObjectives: z.array(nonEmptyString).optional().default([]),
  estimatedTime: estimatedTimeSchema,
  order: z.number().min(1).optional(),
  topics: z.array(topicSchema)
    .min(2, 'Each module must have at least 2 topics'),
  moduleProject: moduleProjectSchema.optional()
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
  modules: z.array(moduleSchema).min(3, 'Each level must have at least 3 modules'),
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
        (topic.subtopics || []).forEach(subtopic => {
          allIds.push(subtopic.id);
          (subtopic.tasks || []).forEach(task => {
            allIds.push(task.id);
          });
        });
        (topic.practicalTasks || []).forEach(task => {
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

// ─── Learning Layer: Lightweight per-level expansion schema ──
// The LLM outputs only titles + time for units. No tasks, no descriptions.

const learningUnitSchema = z.object({
  title: nonEmptyString,
  estimatedTime: estimatedTimeSchema
});

const learningTopicSchema = z.object({
  title: nonEmptyString,
  estimatedTime: estimatedTimeSchema,
  units: z.array(learningUnitSchema).min(2, 'Each topic must have at least 2 units')
});

const learningModuleExpansionSchema = z.object({
  title: nonEmptyString,
  learningObjectives: z.array(nonEmptyString).min(2).optional().default([]),
  topics: z.array(learningTopicSchema).min(2, 'Each module must have at least 2 topics')
});

const learningLevelExpansionSchema = z.object({
  modules: z.array(learningModuleExpansionSchema).min(3, 'Each level must have at least 3 modules')
});

module.exports = {
  plannerOutputSchema,
  builderOutputSchema, 
  detailedLevelSchema,
  moduleSchema,
  learningLevelExpansionSchema,
  finalSkillSchema,
  skillAnalysisRequestSchema,
  skillEnrollmentRequestSchema,
  validateUniqueIds,
  validateTimeEstimates
};