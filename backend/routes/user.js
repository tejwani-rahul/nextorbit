const express = require('express');

const authMiddleware = require('../middleware/authMiddleware');
const {
  getUserSkillProgress,
  getUserLearningProgress,
  updateUserPreferences,
  deleteUserAccount,
  updateUsername,
  updateUserProfileDetails,
  getUserProfile,
} = require('../controllers/userController');
const { getUserEnrollments } = require('../controllers/skillController');

const router = express.Router();

/**
 * User Routes (Clerk-Authenticated)
 * 
 * Note: Password changes, email verification handled by Clerk directly.
 * These routes are for app-specific data only.
 */

// Public profile routes (no auth required to view other users' profiles)
router.get('/:idOrUsername', getUserProfile);

// Profile routes (use /auth/me for getting user)
router.put('/preferences', authMiddleware, updateUserPreferences);
router.put('/profile', authMiddleware, updateUserProfileDetails);
router.put('/username', authMiddleware, updateUsername);

// Progress routes
router.get('/progress/:clerkUserId', authMiddleware, getUserSkillProgress); // OLD SYSTEM
router.get('/learning-progress/:clerkUserId', authMiddleware, getUserLearningProgress); // NEW SYSTEM
router.get('/:clerkUserId/enrollments', authMiddleware, getUserEnrollments);

// Account deletion
router.delete('/delete', authMiddleware, deleteUserAccount);

module.exports = router;

