const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');

const {
  // Legacy CRUD
  getSkills,
  getSkillById,

  // Legacy enrollment
  enrollInSkill,
  unenrollFromSkill,
  updateProgress,
  getSkillEnrollment,
  getSkillProgress,

  // Level-based enrollment
  enrollInLevel,
  completeLevel,
  updateTopicProgress,
  unenrollFromLevel,
  getSkillEnrollmentStatus,
  getMySkillEnrollments,

  // AI/LLM skill learning
  analyzeSkillRequest,
  createGeneratedSkill,
  searchSkills,
  enrollInSkillEnhanced,
  getDetailedSkill,
  getEnrichedTopic,
  getTopicUnitResources,
  enrichSkillResources,
  skillChat,
  explainSkillTopic,
  submitModuleFeedback,
  submitQuizScore,
  completeModule,
  getSkillOverviewEnhanced,
  updateLearningProgress,
  getSkillAnalytics,
  generateTopicQuiz,
  getTopicQuizHistory,
  getQuizAttemptDetail
} = require('../controllers/skillController');

// Public routes
router.get('/', getSkills);

// IMPORTANT: literal paths before /:id
router.post('/analyze', authMiddleware, analyzeSkillRequest);
router.post('/create-generated', authMiddleware, createGeneratedSkill);
router.post('/search', authMiddleware, searchSkills);
router.get('/enrollments/my', authMiddleware, getMySkillEnrollments);

// Param routes
router.get('/:id', getSkillById);

// Legacy enrollment
router.post('/:id/enroll', authMiddleware, enrollInSkill);
router.post('/:id/unenroll', authMiddleware, unenrollFromSkill);
router.post('/:id/progress', authMiddleware, updateProgress);
router.get('/:id/enrollment', authMiddleware, getSkillEnrollment);
router.get('/:id/progress', authMiddleware, getSkillProgress);

// Level-based enrollment
router.post('/:id/enroll-level', authMiddleware, enrollInLevel);
router.post('/:id/complete-level', authMiddleware, completeLevel);
router.post('/:id/update-progress', authMiddleware, updateTopicProgress);
router.post('/:id/unenroll-level', authMiddleware, unenrollFromLevel);
router.get('/:id/enrollment-status', authMiddleware, getSkillEnrollmentStatus);

// Enhanced skill learning
router.post('/:id/enroll-enhanced', authMiddleware, enrollInSkillEnhanced);
router.get('/:id/detailed', authMiddleware, getDetailedSkill);
router.get('/:id/overview', authMiddleware, getSkillOverviewEnhanced);
router.get('/:id/analytics', authMiddleware, getSkillAnalytics);
router.post('/:id/enrich-resources', authMiddleware, enrichSkillResources);
router.post('/:id/chat', authMiddleware, skillChat);
router.post('/:id/modules/:moduleId/feedback', authMiddleware, submitModuleFeedback);
router.post('/:id/modules/:moduleId/quiz-score', authMiddleware, submitQuizScore);
router.post('/:id/modules/:moduleId/complete', authMiddleware, completeModule);

// Topic-level routes
router.get('/:skillId/topics/:topicId/enriched', authMiddleware, getEnrichedTopic);
router.post('/:skillId/topics/:topicId/unit-resources', authMiddleware, getTopicUnitResources);
router.post('/:skillId/topics/:topicId/explain', authMiddleware, explainSkillTopic);
router.post('/:skillId/topics/:topicId/quiz', authMiddleware, generateTopicQuiz);
router.get('/:skillId/topics/:topicId/quiz-history', authMiddleware, getTopicQuizHistory);
router.get('/:skillId/quiz-attempts/:attemptId', authMiddleware, getQuizAttemptDetail);
router.post('/:skillId/progress/update', authMiddleware, updateLearningProgress);

module.exports = router;
