const mongoose = require('mongoose');

// ─── Enhanced Schemas for LLM-Generated Content ───────

const estimatedTimeSchema = new mongoose.Schema({
  hours: {
    type: Number,
    required: true,
    min: 0
  },
  minutes: {
    type: Number,
    default: 0,
    min: 0,
    max: 59
  }
}, { _id: false });

const taskSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['theoretical', 'practical', 'project', 'exercise', 'quiz'],
    required: true
  },
  estimatedTime: estimatedTimeSchema,
  order: {
    type: Number,
    required: true
  },
  isRequired: {
    type: Boolean,
    default: true
  },
  prerequisites: [{
    type: String
  }],
  // Enhanced content fields
  keyTakeaways: [String],
  exampleCode: {
    type: String,
    default: null
  },
  isEnriched: {
    type: Boolean,
    default: false
  }
}, { _id: false });

const subtopicSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    default: ''
  },
  keyPoints: {
    type: [String],
    default: []
  },
  estimatedTime: estimatedTimeSchema,
  order: {
    type: Number,
    required: true
  },
  tasks: [taskSchema],
  resources: {
    videos: [{
      title: String,
      url: String,
      source: String,
      thumbnail: String,
      description: String
    }],
    documentation: [{
      title: String,
      url: String,
      source: String,
      description: String
    }],
    tutorials: [{
      title: String,
      url: String,
      source: String,
      description: String
    }]
  },
  resourcesGeneratedAt: {
    type: Date,
    default: null
  },
  // Enhanced content fields
  isEnriched: {
    type: Boolean,
    default: false
  }
}, { _id: false });

// Enhanced topic schema for detailed LLM content
const topicSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
  // Legacy field for backward compatibility
  quizId: {
    type: String,
    default: null,
  },
  order: {
    type: Number,
    required: true,
  },
  // Enhanced LLM-generated fields
  learningOutcomes: [{
    type: String
  }],
  estimatedTime: {
    type: estimatedTimeSchema,
    default: () => ({ hours: 0, minutes: 30 })
  },
  subtopics: [subtopicSchema],
  practicalTasks: [taskSchema],
  // Resource links (will be populated by resource service)
  resources: {
    videos: [{
      title: String,
      url: String,
      duration: String,
      source: String,
      thumbnail: String
    }],
    documentation: [{
      title: String,
      url: String,
      source: String,
      description: String
    }],
    tutorials: [{
      title: String,
      url: String,
      source: String,
      difficulty: String
    }]
  },
  aiExpansion: {
    simplifiedExplanation: String,
    examples: [String],
    analogies: [String],
    practiceExercises: [{
      title: String,
      instruction: String,
      expectedOutcome: String
    }],
    generatedAt: Date,
    model: String,
    isExpanded: {
      type: Boolean,
      default: false
    }
  },
  // Enhanced content fields  
  isEnriched: {
    type: Boolean,
    default: false
  }
});

const moduleSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    default: ''
  },
  learningObjectives: [{
    type: String,
    required: true
  }],
  estimatedTime: {
    type: estimatedTimeSchema,
    required: true
  },
  order: {
    type: Number,
    required: true
  },
  topics: [topicSchema],
  moduleProject: {
    title: String,
    description: String,
    requirements: [String],
    estimatedTime: estimatedTimeSchema,
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced']
    }
  }
}, { _id: false });

const levelSchema = new mongoose.Schema({
  // Legacy field for backward compatibility
  name: {
    type: String,
    required: true,
    enum: ['beginner', 'intermediate', 'advanced'],
  },
  // Enhanced LLM fields
  level: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced']
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  prerequisites: [String],
  learningObjectives: [{
    type: String,
    required: true
  }],
  estimatedTime: {
    type: estimatedTimeSchema,
    required: true
  },
  // Legacy topics for backward compatibility
  topics: [topicSchema],
  // Enhanced modules structure
  modules: [moduleSchema],
  levelAssessment: {
    type: {
      type: String,
      enum: ['quiz', 'project', 'mixed']
    },
    description: String,
    passingScore: {
      type: Number,
      min: 60,
      max: 100,
      default: 70
    },
    estimatedTime: estimatedTimeSchema
  }
});

const skillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      default: null,
    },
    icon: {
      type: String,
      default: '📚',
    },
    // Legacy roadmap for backward compatibility
    roadmap: [levelSchema],

    // ─── Enhanced LLM-Generated Fields ───────────────

    // Structured levels with detailed content (new system)
    levels: [levelSchema],

    // Total estimated completion time
    totalEstimatedTime: estimatedTimeSchema,

    // Key skill areas covered
    keySkillAreas: [{
      type: String,
      trim: true
    }],

    // Real-world applications
    realWorldApplications: [{
      title: {
        type: String,
        required: true
      },
      description: {
        type: String,
        required: true
      },
      industry: {
        type: String
      },
      complexity: {
        type: String,
        enum: ['beginner', 'intermediate', 'advanced']
      }
    }],

    // Skill dependencies (other skills that help with this one)
    skillDependencies: [{
      skillName: {
        type: String,
        required: true
      },
      level: {
        type: String,
        enum: ['beginner', 'intermediate', 'advanced']
      },
      reason: {
        type: String,
        required: true
      }
    }],

    // Career paths this skill enables
    careerPaths: [{
      title: {
        type: String,
        required: true
      },
      description: {
        type: String,
        required: true
      },
      requiredLevel: {
        type: String,
        enum: ['beginner', 'intermediate', 'advanced']
      },
      salaryRange: String,
      growthPotential: {
        type: String,
        enum: ['low', 'medium', 'high']
      }
    }],

    // ─── Semantic Search & Embedding Fields ──────────

    // Embedding vector for semantic search
    intentVector: [{
      type: Number
    }],

    // Search tags for findability
    searchTags: [{
      type: String,
      trim: true
    }],

    // Alternative names/aliases for this skill
    aliases: [{
      type: String,
      trim: true
    }],

    // ─── Generation Metadata ──────────────────────────

    // Whether this skill was LLM-generated or manually created
    isLLMGenerated: {
      type: Boolean,
      default: false
    },

    // LLM generation metadata
    generationMetadata: {
      plannerModel: String,
      builderModel: String,
      generatedAt: Date,
      generationPromptVersion: String,
      validationStatus: {
        type: String,
        enum: ['pending', 'validated', 'failed'],
        default: 'pending'
      },
      reasoning: String,
      createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      source: String  // e.g. 'analyze_auto_save', 'admin', 'manual'
    },

    // Content enrichment status
    enrichmentStatus: {
      totalTopics: {
        type: Number,
        default: 0
      },
      enrichedTopics: {
        type: Number,
        default: 0
      },
      lastEnrichmentAt: Date
    },

    // ─── Legacy & Platform Fields ─────────────────────

    trending: {
      type: Boolean,
      default: false,
    },
    enrollmentCount: {
      type: Number,
      default: 0,
    },

    // Skill difficulty assessment
    difficulty: {
      type: String,
      enum: ['beginner-friendly', 'intermediate', 'advanced', 'expert'],
      default: 'beginner-friendly'
    },

    // Platform features
    features: {
      hasChat: {
        type: Boolean,
        default: false
      },
      hasCertificate: {
        type: Boolean,
        default: true
      },
      hasProjects: {
        type: Boolean,
        default: false
      },
      hasQuizzes: {
        type: Boolean,
        default: true
      }
    },

    // Status and visibility
    status: {
      type: String,
      enum: ['draft', 'active', 'archived'],
      default: 'active'
    }
  },
  {
    timestamps: true,
  }
);

// ─── Indexes for Performance ──────────────────────────

// Text search index
skillSchema.index({
  name: 'text',
  description: 'text',
  category: 'text',
  keySkillAreas: 'text'
});

// Semantic search support
skillSchema.index({ intentVector: 1 });
skillSchema.index({ aliases: 1 });
skillSchema.index({ searchTags: 1 });

// Query optimization indexes
skillSchema.index({ category: 1, trending: -1 });
skillSchema.index({ status: 1 });
skillSchema.index({ isLLMGenerated: 1 });
skillSchema.index({ 'generationMetadata.validationStatus': 1 });

// ─── Virtual Fields ────────────────────────────────────

// Get completion percentage of content enrichment
skillSchema.virtual('enrichmentPercentage').get(function () {
  if (!this.enrichmentStatus || this.enrichmentStatus.totalTopics === 0) return 0;
  return Math.round((this.enrichmentStatus.enrichedTopics / this.enrichmentStatus.totalTopics) * 100);
});

// Check if fully LLM generated and validated
skillSchema.virtual('isFullyGenerated').get(function () {
  return this.isLLMGenerated &&
    this.generationMetadata?.validationStatus === 'validated' &&
    (this.levels?.length > 0);
});

// Total estimated hours across all levels
skillSchema.virtual('totalHours').get(function () {
  if (this.totalEstimatedTime) {
    return this.totalEstimatedTime.hours + (this.totalEstimatedTime.minutes / 60);
  }

  // Fallback: calculate from levels
  let total = 0;
  const levelsToCheck = Array.isArray(this.levels) ? this.levels : [];

  levelsToCheck?.forEach(level => {
    if (level.estimatedTime) {
      total += level.estimatedTime.hours + (level.estimatedTime.minutes || 0) / 60;
    }
  });

  return Math.round(total * 10) / 10; // Round to 1 decimal
});

// ─── Instance Methods ──────────────────────────────────

// Generate slug from name
skillSchema.methods.generateSlug = function () {
  this.slug = this.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return this.slug;
};

// Update enrichment status after content generation
skillSchema.methods.updateEnrichmentStatus = function () {
  let totalTopics = 0;
  let enrichedTopics = 0;
  const seenTopicKeys = new Set();

  const levelsToCheck = Array.isArray(this.levels) ? this.levels : [];

  levelsToCheck.forEach((level, levelIndex) => {
    const directTopics = Array.isArray(level.topics) ? level.topics : [];
    const moduleTopics = (level.modules || []).flatMap((module) => module.topics || []);

    [...moduleTopics, ...directTopics].forEach((topic, topicIndex) => {
      if (!topic || typeof topic !== 'object') return;

      const topicKey = String(
        topic.id
        || topic._id
        || `${levelIndex}-${topicIndex}-${String(topic.title || '').toLowerCase().trim()}`
      );

      if (seenTopicKeys.has(topicKey)) return;
      seenTopicKeys.add(topicKey);

      totalTopics += 1;
      if (topic.isEnriched) {
        enrichedTopics += 1;
      }
    });
  });

  this.enrichmentStatus = {
    totalTopics,
    enrichedTopics,
    lastEnrichmentAt: new Date()
  };
};

// Check if user can access advanced level
skillSchema.methods.canAccessLevel = function (level, userEnrollment) {
  if (!userEnrollment) return level === 'beginner';

  switch (level) {
    case 'beginner':
      return true;
    case 'intermediate':
      return userEnrollment.levels?.beginner?.completed || false;
    case 'advanced':
      return userEnrollment.levels?.intermediate?.completed || false;
    default:
      return false;
  }
};

// ─── Static Methods ─────────────────────────────────────

// Find skills by similarity threshold
skillSchema.statics.findSimilar = function (skillName, threshold = 0.8) {
  // This will be implemented when vector search is available
  return this.find({
    name: { $regex: skillName, $options: 'i' }
  }).limit(5);
};

// Get trending skills with actual enrollment counts
skillSchema.statics.getTrending = async function (limit = 10) {
  const SkillEnrollment = require('./SkillEnrollment');

  // Get skills with enrollment counts
  const skills = await this.find({ status: 'active' })
    .sort({ enrollmentCount: -1, createdAt: -1 })
    .limit(limit);

  // Update with actual counts
  for (const skill of skills) {
    const actualCount = await SkillEnrollment.countDocuments({ skillId: skill._id });
    if (actualCount !== skill.enrollmentCount) {
      skill.enrollmentCount = actualCount;
      await skill.save();
    }
  }

  return skills;
};

skillSchema.set('toJSON', { virtuals: true });
skillSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Skill', skillSchema);
