const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const {
  toggleFollow,
  getFollowStatus,
  getFollowList,
} = require('../controllers/followController');

const router = express.Router();

// All follow routes require authentication
router.post('/:userId', authMiddleware, toggleFollow);
router.get('/:userId/status', authMiddleware, getFollowStatus);
router.get('/:userId/list', authMiddleware, getFollowList);

module.exports = router;
