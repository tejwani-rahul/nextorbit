const mongoose = require('mongoose');

/**
 * CareerRoadmap Model (Blueprint - Shared Resource)
 * This is a SYSTEM-WIDE library of unique roadmaps.
 * No userId - multiple users can enroll in the same blueprint.
 * Keyed by requestHash (SHA256 of career + tools).
 */
const careerRoadmapSchema = new mongoose.Schema({
  // The Unique Fingerprint (Career + Tools)
  requestHash: {
    type: String,
    required: true,
    unique: true,
    index: true
  },

  // Reference to the Tier 1 Configuration this roadmap was generated from
  configId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareerRoadmapConfiguration',
    index: true
  },
  
  // Meta Data
  careerName: {
    type: String,
    required: true
  },

  selectedTools: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },

  // The Content (Domains, Topics, Prerequisites, Resources)
  // STRUCTURE:
  // {
  //   career: String,
  //   totalEstimatedHours: Number,
  //   domains: [
  //     {
  //       id: String,
  //       category: String,  <-- New
  //       tool: String,      <-- New
  //       name: String,
  //       topics: [...]
  //     }
  //   ]
  // }
  roadmapData: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },

  // Analytics
  usageCount: {
    type: Number,
    default: 0
  },

  generatedByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index for hash-based lookups (cache performance)
careerRoadmapSchema.index({ requestHash: 1 });

module.exports = mongoose.model('CareerRoadmap', careerRoadmapSchema);