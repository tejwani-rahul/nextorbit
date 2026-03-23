const mongoose = require('mongoose');

const careerCounselingMessageSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    index: true
  },
  chatId: {
    type: String,
    required: true,
    index: true
  },
  role: {
    type: String,
    enum: ['user', 'AI'],
    required: true
  },
  message: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: true
});

// Compound index for efficient queries
careerCounselingMessageSchema.index({ userId: 1, chatId: 1, timestamp: 1 });

const CareerCounselingMessage = mongoose.model('CareerCounselingMessage', careerCounselingMessageSchema);

module.exports = CareerCounselingMessage;
