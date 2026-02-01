const mongoose = require('mongoose');

/**
 * RawLLMResponse Model
 * Stores raw LLM responses for testing/debugging
 */
const rawLLMResponseSchema = new mongoose.Schema({
  responseText: {
    type: String,
    required: true
  },
  careerName: {
    type: String,
    default: null
  },
  requestHash: {
    type: String,
    default: null
  },
  model: {
    type: String,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('RawLLMResponse', rawLLMResponseSchema);
