const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  quizId: {
    type: String,
    default: null,
  },
  order: {
    type: Number,
    required: true,
  },
});

const levelSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    enum: ['beginner', 'intermediate', 'advanced'],
  },
  topics: [topicSchema],
});

const skillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      default: null,
    },
    icon: {
      type: String,
      default: '📚',
    },
    roadmap: [levelSchema],
    trending: {
      type: Boolean,
      default: false,
    },
    enrollmentCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Skill', skillSchema);
