const express = require('express');
const router = express.Router();
const {
  getSkills,
  getSkillById,
  enrollInSkill,
  updateProgress,
  getSkillEnrollment,
  getSkillProgress,
  unenrollFromSkill,
  // New level-based functions
  enrollInLevel,
  completeLevel,
  updateTopicProgress,
  getSkillEnrollmentStatus,
  getMySkillEnrollments,
  unenrollFromLevel,
} = require('../controllers/skillController');
const authMiddleware = require('../middleware/authMiddleware');

// Public routes
router.get('/', getSkills);
router.get('/:id', getSkillById);

// Protected routes - OLD SYSTEM (keep for backward compatibility)
router.post('/:id/enroll', authMiddleware, enrollInSkill);
router.post('/:id/unenroll', authMiddleware, unenrollFromSkill);
router.post('/:id/progress', authMiddleware, updateProgress);
router.get('/:id/enrollment', authMiddleware, getSkillEnrollment);
router.get('/:id/progress', authMiddleware, getSkillProgress);

// Protected routes - NEW LEVEL-BASED SYSTEM
router.post('/:id/enroll-level', authMiddleware, enrollInLevel);
router.post('/:id/complete-level', authMiddleware, completeLevel);
router.post('/:id/update-progress', authMiddleware, updateTopicProgress);
router.post('/:id/unenroll-level', authMiddleware, unenrollFromLevel);
router.get('/:id/enrollment-status', authMiddleware, getSkillEnrollmentStatus);
router.get('/enrollments/my', authMiddleware, getMySkillEnrollments);

module.exports = router;
