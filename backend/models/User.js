const mongoose = require('mongoose');

/**
 * Simplified User Model for Clerk-only Authentication
 * 
 * Clerk handles ALL authentication (login, signup, passwords, OAuth, verification)
 * This model stores only app-specific data linked to Clerk user ID
 */
const userSchema = new mongoose.Schema(
  {
    clerkUserId: {
      type: String,
      required: [true, 'Clerk user ID is required'],
      unique: true,
      index: true,
    },
    username: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
      index: true,
      maxLength: 30,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      // Store email exactly as Clerk provides (do NOT lowercase or normalize)
      // This preserves dots in Gmail addresses (e.g., z.y.z@gmail.com)
      index: true,
    },
    profilePhoto: {
      type: String,
      default: '',
    },
    profileBanner: {
      url: {
        type: String,
        default: '',
      },
      publicId: {
        type: String,
        default: '',
      },
    },
    bio: {
      type: String,
      default: '',
      maxLength: 160,
    },
    signInMethod: {
      type: String,
      enum: ['google', 'email_password', 'unknown'],
      default: 'email_password',
    },
    // App-specific preferences (not auth-related)
    preferences: {
      notifications: {
        enabled: { type: Boolean, default: true },       // master toggle
        reply: { type: Boolean, default: true },
        like: { type: Boolean, default: true },
        mention: { type: Boolean, default: true },
        modAction: { type: Boolean, default: true },
      },
      emailUpdates: {
        type: Boolean,
        default: true,
      },
      theme: {
        type: String,
        enum: ['light', 'dark'],
        default: 'light',
      },
    },
  },
  {
    timestamps: true,
  }
);

// Text index for global search
userSchema.index({ username: 'text', fullName: 'text' });

userSchema.method('toJSON', function toJSON() {
  const obj = this.toObject();
  obj.id = obj._id;
  delete obj._id;
  delete obj.__v;
  return obj;
});

module.exports = mongoose.model('User', userSchema);

