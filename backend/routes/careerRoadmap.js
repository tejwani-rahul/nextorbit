const express = require('express');
const router = express.Router();
const careerRoadmapController = require('../controllers/careerRoadmapController');
const authMiddleware = require('../middleware/authMiddleware');

// All routes require authentication
router.use(authMiddleware);

/**
 * Career Roadmap Routes
 */

// POST /api/roadmap/analyze - Analyze career and get configuration
router.post('/analyze', careerRoadmapController.analyzeCareer);

// POST /api/roadmap/generate - Generate full roadmap
router.post('/generate', careerRoadmapController.generateRoadmap);

// GET /api/roadmap/user - Get user's most recent roadmap
router.get('/user', careerRoadmapController.getUserRoadmap);

// GET /api/roadmap/user/all - Get all user's roadmaps
router.get('/user/all', careerRoadmapController.getAllUserRoadmaps);

// DELETE /api/roadmap/:id - Delete a specific roadmap
router.delete('/:id', careerRoadmapController.deleteRoadmap);

module.exports = router;
