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
  
  description: {
    type: String,
    default: ''
  }, // 1-sentence role definition
  
  // SEMANTIC SEARCH: Aliases for exact matching (Layer 1)
  aliases: {
    type: [String],
    default: [],
    index: true
  }, // Normalized variations: ["data scientist", "ml engineer", "react developer"]
  
  searchTags: [String], // Alternative names/spellings: ["data scientist", "ai engineer", "ml engineer"]
  
  // SEMANTIC SEARCH: Vector embeddings for semantic similarity (Layer 3)
  intentVector: {
    type: [Number],
    default: null
  }, // 1024-dimensional embedding from BAAI/bge-large-en-v1.5
  
  // Lifecycle management
  status: {
    type: String,
    enum: ['active', 'pending', 'archived'],
    default: 'active'
  },
  
  fundamentals: [String], // Core prerequisites (concepts): ["Data Structures", "HTTP Protocol", "Git Basics"]
  
  // Using Mixed instead of Map to support keys with dots (e.g., "D3.js", "Node.js")
  domains: { 
    type: mongoose.Schema.Types.Mixed,
    required: true,
    default: {}
  }, // { "Core Languages": ["Python", "JavaScript"], "Testing Frameworks": ["Jest", "Pytest"] }
  
  dependencies: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }, // Holds { constraints: [...] } — tool relationship rules (requires_tool, incompatible_pair, exclusive_group)
  
  // Legacy field - kept for backward compatibility
  suggestedTools: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // New "Golden Path" - recommended starter stack for beginners
  defaultStack: {
    type: [String],
    default: []
  }, // Auto-populated from first recommendedStack — e.g. ["React", "Next.js", "TypeScript", "PostgreSQL"]
  
  // NEW: Multiple career archetypes ("Broad Menu, Strict Recipes")
  // Allows users to choose between different valid paths (e.g., ML Engineer vs ML Researcher)
  recommendedStacks: {
    type: [{
      name: String,           // e.g., "The ML Engineer (Production)"
      description: String,    // e.g., "Focuses on deploying scalable models..."
      tools: [String]        // e.g., ["Python", "PyTorch", "Docker", "Kubernetes"]
    }],
    default: []
  },
  // Career metadata
  meta: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }, // { complexity: "High", popularity: "Trending" }
  
  reasoning: String, // LLM's explanation

  // Career archetype used for Dynamic Prompt Assembly (DPA)
  // Determines which specialized prompt rules were applied during generation
  archetype: {
    type: String,
    enum: ['ENGINEERING_IMPLEMENTATION', 'DATA_RESEARCH', 'DATA_STORAGE_ARCHITECTURE', 
      'DESIGN_UI_UX', 'CORE_CS_SYSTEMS', 'MACRO_SYSTEMS_ARCHITECTURE', 
      'QUALITY_ASSURANCE_TESTING', 'MOBILE_DEVELOPMENT', 'GAME_DEVELOPMENT', 
      'BLOCKCHAIN_WEB3' ,'PRODUCT_STRATEGY', 'INFRA_PLATFORM', 'SECURITY_COMPLIANCE'],
    default: 'ENGINEERING_IMPLEMENTATION'
  },
  
  createdAt: { 
    type: Date, 
    default: Date.now 
  },
  
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  // Audit: which user first triggered generation of this config
  generatedByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Metrics
  usageCount: {
    type: Number,
    default: 0
  } // Track how many times this configuration was used
});

// Text index for basic search
careerRoadmapConfigurationSchema.index({ canonicalName: 'text', searchTags: 'text', aliases: 'text' });

// Index for vector search (created separately in MongoDB Atlas)
// Vector index name: 'career_vector_index' on field 'intentVector'

// Update timestamp on save
careerRoadmapConfigurationSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('CareerRoadmapConfiguration', careerRoadmapConfigurationSchema);
