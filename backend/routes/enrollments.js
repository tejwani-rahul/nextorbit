const express = require('express');
const router = express.Router();
const { getMyEnrollments } = require('../controllers/skillController');
const authMiddleware = require('../middleware/authMiddleware');

// Get current user's enrollments
router.get('/me', authMiddleware, getMyEnrollments);

module.exports = router;
