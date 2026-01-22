const mongoose = require('mongoose');

const careerRoadmapSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    index: true
  },
  careerName: {
    type: String,
    required: true
  },
  selectedTools: {
    frontend: [String],
    backend: [String],
    database: [String],
    devOps: [String]
  },
  roadmapData: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Index for faster queries
careerRoadmapSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('CareerRoadmap', careerRoadmapSchema);
