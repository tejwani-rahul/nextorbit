const mongoose = require('mongoose');

// ─── Embedded: per-question answer record ────────────────
const quizAnswerSchema = new mongoose.Schema({
  questionId: {
    type: String,
    required: true
  },
  questionText: {
    type: String,
    required: true
  },
  options: {
    type: [String],
    required: true,
    validate: {
      validator: (v) => Array.isArray(v) && v.length >= 2 && v.length <= 6,
      message: 'Options must have between 2 and 6 choices'
    }
  },
  correctIndex: {
    type: Number,
    required: true,
    min: 0
  },
  selectedIndex: {
    type: Number,
    required: true,
    default: -1
  },
  isCorrect: {
    type: Boolean,
    required: true
  },
  explanation: {
    type: String,
    default: ''
  },
  order: {
    type: Number,
    required: true
  }
}, { _id: false });

// ─── Main: one document per quiz submission ──────────────
const quizAttemptSchema = new mongoose.Schema({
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
  enrollmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SkillEnrollment',
    required: true
  },
  level: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    required: true
  },
  moduleId: {
    type: String,
    default: null
  },
  topicId: {
    type: String,
    required: true
  },
  // Raw correct count (e.g. 4 out of 5)
  score: {
    type: Number,
    required: true,
    min: 0
  },
  // Total number of questions
  maxScore: {
    type: Number,
    required: true,
    min: 1
  },
  // Computed: Math.round(score / maxScore * 100)
  percentage: {
    type: Number,
    required: true,
    min: 0,
    max: 100
  },
  passed: {
    type: Boolean,
    required: true
  },
  // Time tracking
  durationSeconds: {
    type: Number,
    default: null,
    min: 0
  },
  startedAt: {
    type: Date,
    default: null
  },
  completedAt: {
    type: Date,
    default: Date.now,
    required: true
  },
  // Embedded answers — always read with the attempt
  answers: {
    type: [quizAnswerSchema],
    default: []
  }
}, {
  timestamps: true
});

// ─── Indexes ─────────────────────────────────────────────
// "Latest attempt for a topic" — cooldown checks, history
quizAttemptSchema.index({ userId: 1, skillId: 1, topicId: 1, completedAt: -1 });
// "All attempts for a level" — level analytics
quizAttemptSchema.index({ userId: 1, skillId: 1, level: 1 });
// "Platform analytics per topic" — aggregate scores
quizAttemptSchema.index({ skillId: 1, topicId: 1 });
// "Join back to enrollment" — cascade lookups
quizAttemptSchema.index({ enrollmentId: 1 });

quizAttemptSchema.set('toJSON', { virtuals: true });
quizAttemptSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('QuizAttempt', quizAttemptSchema);
