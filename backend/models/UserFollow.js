const mongoose = require('mongoose');

const userFollowSchema = new mongoose.Schema(
  {
    followerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    followingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

// A user can follow another user only once
userFollowSchema.index({ followerId: 1, followingId: 1 }, { unique: true });
// Fast lookup: all followers of a user
userFollowSchema.index({ followingId: 1 });
// Fast lookup: all users a user follows
userFollowSchema.index({ followerId: 1 });

module.exports = mongoose.model('UserFollow', userFollowSchema);
