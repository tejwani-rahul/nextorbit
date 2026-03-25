const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author is required'],
    },
    content: {
      type: String,
      trim: true,
      maxlength: [2000, 'Post content cannot exceed 2000 characters'],
    },
    image: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    images: [
      {
        url: { type: String, default: '' },
        publicId: { type: String, default: '' },
      }
    ],
    upvotes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    downvotes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    repostOriginal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null,
    },
    repostCaption: {
      type: String,
      trim: true,
    },
    commentCount: {
      type: Number,
      default: 0,
    },
    views: {
      type: Number,
      default: 0,
    },
    communityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community',
      default: null,
    },
  },
  { timestamps: true }
);

// Add index for text search
postSchema.index({ content: 'text', repostCaption: 'text' });

postSchema.pre('validate', function(next) {
  // Post must have either content or an image or multiple images or be a repost
  if (!this.content && !this.image?.url && (!this.images || this.images.length === 0) && !this.repostOriginal) {
    next(new Error('Post must have text content, an image, or be a repost'));
  } else {
    next();
  }
});

postSchema.method('toJSON', function() {
  const obj = this.toObject();
  obj.id = obj._id;
  delete obj._id;
  delete obj.__v;
  return obj;
});

module.exports = mongoose.model('Post', postSchema);
