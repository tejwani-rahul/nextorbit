const express = require('express');
const { body, validationResult } = require('express-validator');
const { syncUser, getCurrentUser, updateUserProfile } = require('../controllers/authController');

const router = express.Router();

// Validation error handler middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    console.log('[VALIDATION] Errors:', errors.array());
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(err => `${err.path}: ${err.msg}`)
    });
  }
  next();
};

/**
 * Authentication Routes - Clerk Only
 * 
 * All authentication handled by Clerk.
 * These routes only manage MongoDB user metadata.
 * 
 * Note: We don't use requireAuth() middleware because it returns 302 redirects
 * for API routes. Instead, controllers manually check req.auth.userId (set by
 * clerkMiddleware) and return JSON 401 errors if not authenticated.
 */

// Sync Clerk user to MongoDB (after Clerk auth completes)
router.post(
  '/sync-user',
  [
    body('fullName').optional().isString().trim(),
    // IMPORTANT: Do NOT normalize or canonicalize emails here.
    // Store the email exactly as Clerk provides (primaryEmailAddress.emailAddress).
    body('email').isEmail().withMessage('Valid email is required'),
    body('profilePhoto').optional().isString().trim(),
    body('signInMethod').optional().isString().trim(),
  ],
  handleValidationErrors,
  syncUser
);

// Get current user from MongoDB
router.get('/me', getCurrentUser);

// Update user profile in MongoDB
router.put(
  '/update-profile',
  [
    body('fullName').optional().isString().trim(),
    body('profilePhoto').optional().isString().trim(),
  ],
  handleValidationErrors,
  updateUserProfile
);

module.exports = router;

