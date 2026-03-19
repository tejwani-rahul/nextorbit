const mongoose = require('mongoose');

/**
 * Certificate Model
 * 
 * Stores issued certificates for users who complete 100% of a skill roadmap.
 * Each certificate has a unique ID for verification purposes.
 */
const certificateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    userName: {
      type: String,
      required: [true, 'User name is required'],
      trim: true,
    },
    careerPath: {
      type: String,
      required: [true, 'Career path is required'],
      trim: true,
    },
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'], // ✅ fixed
      default: null,
      index: true,
    },
    skillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Skill',
      required: [true, 'Skill ID is required'],
    },
    completionDate: {
      type: Date,
      required: [true, 'Completion date is required'],
      default: Date.now,
    },
    certificateId: {
      type: String,
      required: [true, 'Certificate ID is required'],
      unique: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for user, skill, and level combination
certificateSchema.index(
  { userId: 1, skillId: 1, level: 1 },
  { unique: true }
);

// Generate unique certificate ID before validation
certificateSchema.pre('validate', function (next) {
  if (!this.certificateId) {
    // Format: NO-YYYYMMDD-RANDOMHEX
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
    const randomHex = Math.random()
      .toString(16)
      .substring(2, 10)
      .toUpperCase();

    this.certificateId = `NO-${dateStr}-${randomHex}`;
  }
  next();
});

module.exports = mongoose.model('Certificate', certificateSchema);