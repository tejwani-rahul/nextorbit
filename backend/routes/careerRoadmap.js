const express = require('express');
const router = express.Router();
const careerConfigurationController = require('../controllers/career/careerConfigurationController');
const careerRoadmapController = require('../controllers/career/careerRoadmapController');
const careerRoadmapEnrollmentController = require('../controllers/career/careerRoadmapEnrollmentController');
const contentController = require('../controllers/career/contentController');
const authMiddleware = require('../middleware/authMiddleware');

// Public route
// GET /api/roadmap/report/verify/:enrollmentId - Verify report by enrollment reference
router.get('/report/verify/:enrollmentId', careerRoadmapEnrollmentController.verifyProgressReport);

// All routes require authentication
router.use(authMiddleware);

/**
 * Career Roadmap Routes
 * Separated into 3 focused controllers following Single Responsibility Principle:
 * 
 * 1. Career Configuration - "What is this career?"
 * 2. Roadmap Blueprint - "What does learning this stack look like?"
 * 3. Roadmap Enrollment - "Which user is doing which roadmap?"
 */

// ===== CAREER CONFIGURATION =====
// POST /api/roadmap/analyze - Analyze career and get configuration
router.post('/analyze', careerConfigurationController.analyzeCareer);

// POST /api/roadmap/resolve - Batch resolve career names
router.post('/resolve', careerConfigurationController.resolveCareer);

// GET /api/roadmap/career/:id - Get career config by ID
router.get('/career/:id', careerConfigurationController.getCareerById);

// ===== ROADMAP BLUEPRINT =====
// POST /api/roadmap/blueprint - Create or fetch roadmap blueprint
router.post('/blueprint', careerRoadmapController.createBlueprint);

// GET /api/roadmap/blueprint/:hash - Get blueprint by hash
router.get('/blueprint/:hash', careerRoadmapController.getBlueprintByHash);

// ===== ROADMAP ENROLLMENT =====
// POST /api/roadmap/enroll - Enroll user in a roadmap
router.post('/enroll', careerRoadmapEnrollmentController.enrollUser);

// GET /api/roadmap/user - Get user's most recent roadmap
router.get('/user', careerRoadmapEnrollmentController.getUserRoadmap);

// GET /api/roadmap/user/all - Get all user's roadmaps
router.get('/user/all', careerRoadmapEnrollmentController.getAllUserRoadmaps);

// GET /api/roadmap/enrollment/:id - Get enrollment by ID with progress
router.get('/enrollment/:id', careerRoadmapEnrollmentController.getEnrollmentById);

// GET /api/roadmap/enrollment/:id/report - Download completed roadmap progress report PDF
router.get('/enrollment/:id/report', careerRoadmapEnrollmentController.generateProgressReport);

// PATCH /api/roadmap/enrollment/:id/progress - Update progress
router.patch('/enrollment/:id/progress', careerRoadmapEnrollmentController.updateProgress);

// DELETE /api/roadmap/enrollment/:id - Delete enrollment
router.delete('/enrollment/:id', careerRoadmapEnrollmentController.deleteEnrollment);

// ===== CONTENT GENERATION =====
// POST /api/roadmap/content - Get or generate module content
router.post('/content', contentController.getModuleContent);

module.exports = router;
