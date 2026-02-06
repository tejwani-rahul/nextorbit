const mongoose = require('mongoose');

/**
 * TrendScoutResponse Model
 * Stores raw responses from Tavily trend searches
 * Used for analytics, auditing, and debugging trend recommendations
 */
const trendScoutResponseSchema = new mongoose.Schema({
  careerName: {
    type: String,
    required: true,
    index: true
  },
  
  query: {
    type: String,
    required: true
  },
  
  // Raw Tavily API response (full JSON)
  rawResponse: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  
  // Extracted fields for quick queries
  answer: {
    type: String,
    default: ''
  },
  
  resultCount: {
    type: Number,
    default: 0
  },
  
  sources: [{
    title: String,
    url: String,
    content: String,
    score: Number
  }],
  
  // Metadata
  searchDepth: {
    type: String,
    enum: ['basic', 'advanced'],
    default: 'basic'
  },
  
  success: {
    type: Boolean,
    default: true
  },
  
  errorMessage: {
    type: String,
    default: null
  },
  
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Index for efficient queries
trendScoutResponseSchema.index({ careerName: 1, createdAt: -1 });

module.exports = mongoose.model('TrendScoutResponse', trendScoutResponseSchema);
