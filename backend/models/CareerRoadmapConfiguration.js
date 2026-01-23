const mongoose = require('mongoose');

/**
 * CareerRoadmapConfiguration Model
 * Stores the analyzed configuration (fundamentals, domains, tools) for a career
 * This is the FIRST TIER of caching - stores the "analysis" result
 * Prevents redundant LLM calls for the same career type
 */
const careerRoadmapConfigurationSchema = new mongoose.Schema({
  canonicalName: { 
    type: String, 
    required: true, 
    unique: true
  }, // Correct spelling: "Data Science", "Full Stack Developer"
  
  searchTags: [String], // Alternative names/spellings: ["data scientist", "ai engineer", "ml engineer"]
  
  fundamentals: [String], // Core prerequisites: ["Math", "Statistics", "Python Basics"]
  
  // Using Mixed instead of Map to support keys with dots (e.g., "D3.js", "Node.js")
  domains: { 
    type: mongoose.Schema.Types.Mixed,
    required: true,
    default: {}
  }, // { "Languages": ["Python", "R"], "Tools": ["Pandas", "NumPy"] }
  
  dependencies: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }, // { "React": ["JavaScript"], "TensorFlow": ["Python"] }
  
  suggestedTools: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }, // Recommended tools per domain
  
  reasoning: String, // LLM's explanation
  
  createdAt: { 
    type: Date, 
    default: Date.now 
  },
  
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  // Metrics
  usageCount: {
    type: Number,
    default: 0
  } // Track how many times this configuration was used
});

// Text index for basic search
careerRoadmapConfigurationSchema.index({ canonicalName: 'text', searchTags: 'text' });

// Update timestamp on save
careerRoadmapConfigurationSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('CareerRoadmapConfiguration', careerRoadmapConfigurationSchema);
