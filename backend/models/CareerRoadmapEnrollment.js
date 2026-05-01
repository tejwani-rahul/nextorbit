const mongoose = require('mongoose');

/**
 * CareerRoadmapEnrollment Model (Enrollment - User Instance)
 * Tracks individual user's progress on a specific roadmap blueprint.
 * References CareerRoadmap (the shared content) via roadmapHash.
 */
const careerRoadmapEnrollmentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Industry-Standard Reference to the Shared Blueprint
  roadmapId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareerRoadmap',
    required: true,
    index: true
  },

  // Legacy string reference (kept for hash lookups)
  roadmapHash: {
    type: String,
    required: true
  },
  
  // Snapshot for faster dashboard loading (without population)
  careerName: {
    type: String,
    required: true
  },
  
  // User State
  status: {
    type: String,
    enum: ['active', 'completed', 'archived'],
    default: 'active'
  },
  
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  }, // Percentage (0-100)
  
  // Track specific topic completion (legacy)
  // Array of topic IDs from the blueprint's roadmapData
  completedTopicIds: [{
    type: String
  }],
  
  // Track unit-level completion
  // Array of unit IDs: "topicId-unit-0", "topicId-unit-1", etc.
  completedUnits: [{
    type: String
  }],
  
  // User notes/customizations (optional)
  notes: {
    type: String,
    default: ''
  },
  
  // Timestamps
  startedAt: {
    type: Date,
    default: Date.now
  },
  
  lastAccessedAt: {
    type: Date,
    default: Date.now
  },
  
  completedAt: {
    type: Date
  }
});

// Ensure a user can only enroll in a specific stack ONCE
careerRoadmapEnrollmentSchema.index({ userId: 1, roadmapHash: 1 }, { unique: true });

// Index for dashboard queries (get all my active roadmaps)
careerRoadmapEnrollmentSchema.index({ userId: 1, status: 1, lastAccessedAt: -1 });

// Update lastAccessedAt before saving
careerRoadmapEnrollmentSchema.pre('save', function(next) {
  this.lastAccessedAt = Date.now();
  
  // Auto-set completedAt when status changes to completed
  if (this.status === 'completed' && !this.completedAt) {
    this.completedAt = Date.now();
  }
  
  next();
});

module.exports = mongoose.model('CareerRoadmapEnrollment', careerRoadmapEnrollmentSchema);
