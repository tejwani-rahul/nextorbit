const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['REPLY', 'LIKE', 'MENTION', 'MOD_ACTION', 'FOLLOW', 'COMMUNITY_INVITE'],
      required: true,
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null,
    },
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment',
      default: null,
    },
    communityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community',
      default: null,
    },
    message: {
      type: String,
      default: '',
    },
    read: {
      type: Boolean,
      default: false,
    },
    // Tracks how many events were folded into this notification (e.g. "5 people liked your post")
    aggregateCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    // Last interaction timestamp used for feed ordering (e.g. aggregated likes bump this)
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
    // TTL: Mongo automatically removes the document when this date is in the past
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
    },
  },
  { timestamps: true }
);

// Primary query index: paginated fetch for a user, newest activity first
notificationSchema.index({ recipientId: 1, lastActivityAt: -1 });

// Unread/count queries for a user
notificationSchema.index({ recipientId: 1, read: 1, lastActivityAt: -1 });

// Deduplication index: find existing unread notification of the same type for the same target
notificationSchema.index({ recipientId: 1, type: 1, postId: 1, read: 1 });

// TTL index: MongoDB auto-deletes documents once expiresAt is in the past
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

notificationSchema.method('toJSON', function () {
  const obj = this.toObject();
  obj.id = obj._id;
  delete obj._id;
  delete obj.__v;
  return obj;
});

module.exports = mongoose.model('Notification', notificationSchema);
