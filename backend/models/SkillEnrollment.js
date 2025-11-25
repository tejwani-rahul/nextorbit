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

skillEnrollmentSchema.set('toJSON', { virtuals: true });
skillEnrollmentSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('SkillEnrollment', skillEnrollmentSchema);
