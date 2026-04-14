const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  getCommunities,
  getCommunityBySlug,
  getMyCommunityActivity,
  createCommunity,
  updateCommunity,
  deleteCommunity,
  followCommunity,
  unfollowCommunity,
} = require('../controllers/communityController');

// Authenticated routes (authMiddleware required — controller checks req.user for follow state)
router.get('/', authMiddleware, getCommunities);
router.get('/me/activity', authMiddleware, getMyCommunityActivity);
router.get('/:slug', authMiddleware, getCommunityBySlug);

// Protected routes
router.post('/', authMiddleware, createCommunity);
router.put('/:id', authMiddleware, updateCommunity);
router.delete('/:id', authMiddleware, deleteCommunity);
router.post('/:id/follow', authMiddleware, followCommunity);
router.post('/:id/unfollow', authMiddleware, unfollowCommunity);

module.exports = router;
