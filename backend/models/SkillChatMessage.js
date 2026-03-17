const mongoose = require('mongoose');

const skillChatMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    skillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Skill',
      required: true,
      index: true
    },
    sessionId: {
      type: String,
      default: 'default',
      index: true
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true
    },
    content: {
      type: String,
      required: true
    },
    metadata: {
      moduleId: String,
      topicId: String,
      userLevel: String,
      contextType: String,
      model: String
    }
  },
  {
    timestamps: true
  }
);

skillChatMessageSchema.index({ userId: 1, skillId: 1, sessionId: 1, createdAt: -1 });

module.exports = mongoose.model('SkillChatMessage', skillChatMessageSchema);
