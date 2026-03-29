const express = require('express');
const router = express.Router();
const {
  searchTop,
  searchPosts,
  searchUsers,
  searchCommunities,
} = require('../controllers/searchController');

// All search routes are public (no auth required)
router.get('/top', searchTop);
router.get('/posts', searchPosts);
router.get('/users', searchUsers);
router.get('/communities', searchCommunities);

module.exports = router;
