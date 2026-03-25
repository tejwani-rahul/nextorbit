const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  getPosts,
  getPostById,
  createPost,
  createRepost,
  deletePost,
  toggleLikePost,
  searchPosts,
  getUserPosts,
  getCommunityPosts,
} = require('../controllers/postController');

// Search is placed before /:id to prevent "search" being treated as an id
router.get('/search', searchPosts);
router.get('/user/:clerkId', getUserPosts);
router.get('/community/:communityId', getCommunityPosts);

router.get('/', getPosts);
router.get('/:id', getPostById);

// Protected routes
router.use(authMiddleware);

router.post('/', createPost);
router.post('/:id/repost', createRepost);
router.delete('/:id', deletePost);
router.post('/:id/like', toggleLikePost);

module.exports = router;
