const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  roadmapId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareerRoadmap',
    required: true,
  },
  enrollmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareerRoadmapEnrollment',
    required: true,
    unique: true,
  },
  generatedDate: {
    type: Date,
    default: Date.now,
    required: true,
  },
  summary: {
    type: String,
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 2000,
  },
  status: {
    type: String,
    enum: ['pending', 'generated', 'completed'],
    default: 'generated',
    required: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('Report', reportSchema);
