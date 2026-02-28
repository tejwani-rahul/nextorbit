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

// New Skill Learning Module controllers
const {
  // Core skill analysis & generation
  analyzeSkillRequest,
  createGeneratedSkill,
  searchSkills,
  
  // Enhanced enrollment management
  enrollInSkillEnhanced,
  getDetailedSkill,
  
  // Content enrichment & resources
  getEnrichedTopic,
  enrichSkillResources,
  
  // AI chat integration  
  skillChat,
  explainSkillTopic,
  getSkillOverviewEnhanced,
  
  // Progress tracking & analytics
  updateLearningProgress,
  getSkillAnalytics
} = require('../controllers/skillLearningController');

const authMiddleware = require('../middleware/authMiddleware');

// Public routes
router.get('/', getSkills);
router.get('/:id', getSkillById);

// ===== LEGACY SYSTEM (Backward Compatibility) =====
// Protected routes - OLD SYSTEM (keep for backward compatibility)
router.post('/:id/enroll', authMiddleware, enrollInSkill);
router.post('/:id/unenroll', authMiddleware, unenrollFromSkill);
router.post('/:id/progress', authMiddleware, updateProgress);
router.get('/:id/enrollment', authMiddleware, getSkillEnrollment);
router.get('/:id/progress', authMiddleware, getSkillProgress);

// Protected routes - LEVEL-BASED SYSTEM (keep for backward compatibility)
router.post('/:id/enroll-level', authMiddleware, enrollInLevel);
router.post('/:id/complete-level', authMiddleware, completeLevel);
router.post('/:id/update-progress', authMiddleware, updateTopicProgress);
router.post('/:id/unenroll-level', authMiddleware, unenrollFromLevel);
router.get('/:id/enrollment-status', authMiddleware, getSkillEnrollmentStatus);
router.get('/enrollments/my', authMiddleware, getMySkillEnrollments);

// ===== SKILL LEARNING MODULE (LLM-Generated Skills) =====

// ─── Skill Analysis & Generation ──────────────────────
// POST /api/skills/analyze - Analyze skill request (semantic search + LLM generation)
router.post('/analyze', authMiddleware, analyzeSkillRequest);

// POST /api/skills/create-generated - Create new skill from LLM-generated content
router.post('/create-generated', authMiddleware, createGeneratedSkill);

// POST /api/skills/search - Semantic search for existing skills
router.post('/search', authMiddleware, searchSkills);

// ─── Enhanced Enrollment & Skill Details ──────────────
// POST /api/skills/:id/enroll-enhanced - Enhanced enrollment with learning goals
router.post('/:id/enroll-enhanced', authMiddleware, enrollInSkillEnhanced);

// GET /api/skills/:id/detailed - Get comprehensive skill details with progress
router.get('/:id/detailed', authMiddleware, getDetailedSkill);

// GET /api/skills/:id/overview - Get AI-generated skill overview with guidance  
router.get('/:id/overview', authMiddleware, getSkillOverviewEnhanced);

// ─── Content Enrichment & Resources ────────────────────
// GET /api/skills/:skillId/topics/:topicId/enriched - Get topic with resources and enriched content
router.get('/:skillId/topics/:topicId/enriched', authMiddleware, getEnrichedTopic);

// POST /api/skills/:id/enrich-resources - Enrich skill with YouTube videos, docs, tutorials
router.post('/:id/enrich-resources', authMiddleware, enrichSkillResources);

// ─── AI Chat Integration ───────────────────────────────
// POST /api/skills/:id/chat - Process contextual chat message within skill learning
router.post('/:id/chat', authMiddleware, skillChat);

// POST /api/skills/:skillId/topics/:topicId/explain - Get AI explanation for specific topic
router.post('/:skillId/topics/:topicId/explain', authMiddleware, explainSkillTopic);

// ─── Progress Tracking & Analytics ─────────────────────
// POST /api/skills/:skillId/progress/update - Update learning progress with enhanced tracking
router.post('/:skillId/progress/update', authMiddleware, updateLearningProgress);

// GET /api/skills/:id/analytics - Get comprehensive learning analytics and insights
router.get('/:id/analytics', authMiddleware, getSkillAnalytics);

module.exports = router;
