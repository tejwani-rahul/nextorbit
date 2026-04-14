const mongoose = require('mongoose');

const topicProgressSchema = new mongoose.Schema({
  topicId: {
    type: String,
    required: true
  },
  completed: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  },
  completedUnitIds: {
    type: [String],
    default: []
  },
  quizPassed: {
    type: Boolean,
    default: false
  },
  quizPassedAt: {
    type: Date
  },
  lastQuizScore: {
    type: Number,
    min: 0,
    max: 100
  },
  bestQuizScore: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  quizAttempts: {
    type: Number,
    min: 0,
    default: 0
  }
}, { _id: false });

const levelStatusSchema = new mongoose.Schema({
  enrolled: {
    type: Boolean,
    default: false
  },
  completed: {
    type: Boolean,
    default: false
  },
  enrolledAt: {
    type: Date
  },
  completedAt: {
    type: Date
  }
}, { _id: false });

const moduleProgressSchema = new mongoose.Schema({
  level: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    required: true
  },
  moduleId: {
    type: String,
    required: true
  },
  completed: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  },
  rating: {
    type: Number,
    min: 1,
    max: 5
  },
  feedback: {
    type: String,
    trim: true,
    maxlength: 1000
  },
  quizScore: {
    type: Number,
    min: 0,
    max: 100
  },
  lastUpdatedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const quizAttemptSchema = new mongoose.Schema({
  level: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    required: true
  },
  moduleId: {
    type: String,
    required: true
  },
  topicId: {
    type: String,
    required: true
  },
  score: {
    type: Number,
    required: true,
    min: 0
  },
  maxScore: {
    type: Number,
    required: true,
    min: 1
  },
  percentage: {
    type: Number,
    min: 0,
    max: 100
  },
  attemptedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const skillEnrollmentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  skillId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Skill',
    required: true
  },
  levels: {
    beginner: {
      type: levelStatusSchema,
      default: () => ({ enrolled: false, completed: false })
    },
    intermediate: {
      type: levelStatusSchema,
      default: () => ({ enrolled: false, completed: false })
    },
    advanced: {
      type: levelStatusSchema,
      default: () => ({ enrolled: false, completed: false })
    }
  },
  progress: {
    beginner: {
      type: [topicProgressSchema],
      default: []
    },
    intermediate: {
      type: [topicProgressSchema],
      default: []
    },
    advanced: {
      type: [topicProgressSchema],
      default: []
    }
  },
  lastAccessedAt: {
    type: Date,
    default: Date.now
  },
  moduleProgress: {
    type: [moduleProgressSchema],
    default: []
  },
  quizScores: {
    type: [quizAttemptSchema],
    default: []
  },
  masteryScore: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  }
}, {
  timestamps: true
});

// Compound index to ensure one enrollment per user per skill
skillEnrollmentSchema.index({ userId: 1, skillId: 1 }, { unique: true });

// Virtual for overall progress percentage
skillEnrollmentSchema.virtual('overallProgress').get(function() {
  const allTopics = [
    ...this.progress.beginner,
    ...this.progress.intermediate,
    ...this.progress.advanced
  ];
  
  if (allTopics.length === 0) return 0;
  
  const completedCount = allTopics.filter(t => t.completed).length;
  return Math.round((completedCount / allTopics.length) * 100);
});

// Virtual for current level
skillEnrollmentSchema.virtual('currentLevel').get(function() {
  if (this.levels.advanced.enrolled || this.levels.advanced.completed) {
    return 'advanced';
  }
  if (this.levels.intermediate.enrolled || this.levels.intermediate.completed) {
    return 'intermediate';
  }
  if (this.levels.beginner.enrolled || this.levels.beginner.completed) {
    return 'beginner';
  }
  return null;
});

// Method to check if a level is unlocked
skillEnrollmentSchema.methods.isLevelUnlocked = function(level) {
  if (level === 'beginner') return true;
  if (level === 'intermediate') return this.levels.beginner.completed;
  if (level === 'advanced') return this.levels.intermediate.completed;
  return false;
};

// Method to calculate level progress percentage
skillEnrollmentSchema.methods.getLevelProgress = function(level) {
  const topics = this.progress[level] || [];
  if (topics.length === 0) return 0;
  
  const completedCount = topics.filter(t => t.completed).length;
  return Math.round((completedCount / topics.length) * 100);
};

skillEnrollmentSchema.methods.getAverageQuizScore = function() {
  if (!this.quizScores.length) return 0;
  const total = this.quizScores.reduce((sum, attempt) => sum + (attempt.percentage || 0), 0);
  return Math.round(total / this.quizScores.length);
};

skillEnrollmentSchema.methods.recalculateMasteryScore = function() {
  const completionWeight = 0.6;
  const quizWeight = 0.3;
  const feedbackWeight = 0.1;

  const completionScore = this.overallProgress || 0;
  const quizScore = this.getAverageQuizScore();

  const ratedModules = this.moduleProgress.filter(m => typeof m.rating === 'number');
  const averageRating = ratedModules.length
    ? ratedModules.reduce((sum, module) => sum + module.rating, 0) / ratedModules.length
    : 0;
  const ratingScore = averageRating ? Math.round((averageRating / 5) * 100) : 0;

  const mastery =
    completionScore * completionWeight +
    quizScore * quizWeight +
    ratingScore * feedbackWeight;

  this.masteryScore = Math.max(0, Math.min(100, Math.round(mastery)));
  return this.masteryScore;
};

skillEnrollmentSchema.set('toJSON', { virtuals: true });
skillEnrollmentSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('SkillEnrollment', skillEnrollmentSchema);
