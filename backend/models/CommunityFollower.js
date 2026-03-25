const mongoose = require('mongoose');

const communityFollowerSchema = new mongoose.Schema(
  {
    communityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

// Compound unique index: a user can follow a community only once
communityFollowerSchema.index({ communityId: 1, userId: 1 }, { unique: true });
// Fast lookup: all communities a user follows
communityFollowerSchema.index({ userId: 1 });

module.exports = mongoose.model('CommunityFollower', communityFollowerSchema);
