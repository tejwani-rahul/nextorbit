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
  
  // Meta Data
  careerName: {
    type: String,
    required: true
  },
  
  selectedTools: {
    type: mongoose.Schema.Types.Mixed, // { "Languages": ["Python"], "ML Models": [...] }
    required: true
  },
  
  // The Content (Domains, Topics, Prerequisites, Resources)
  roadmapData: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  
  // Analytics
  usageCount: {
    type: Number,
    default: 0
  }, // How many users enrolled?
  
  generatedByUserId: {
    type: String
  }, // Credit the first discoverer (metadata only)
  
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index for hash-based lookups (cache performance)
careerRoadmapSchema.index({ requestHash: 1 });

module.exports = mongoose.model('CareerRoadmap', careerRoadmapSchema);
