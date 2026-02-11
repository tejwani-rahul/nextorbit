const express = require('express');
const router = express.Router();
const forumController = require('../controllers/forumController');
const authMiddleware = require('../middleware/authMiddleware');

// Public routes (no auth required)
router.get('/posts', forumController.getPosts);
router.get('/posts/:postId', forumController.getPost);
router.get('/posts/:postId/replies', forumController.getRepliesForPost);

// Protected routes (auth required)
router.post('/posts', authMiddleware, forumController.createPost);
router.delete('/posts/:postId', authMiddleware, forumController.deletePost);
router.post('/posts/:postId/like', authMiddleware, forumController.likePost);

router.post('/posts/:postId/replies', authMiddleware, forumController.addReply);
router.post('/replies/:replyId/like', authMiddleware, forumController.likeReply);

router.post('/replies/:replyId/comments', authMiddleware, forumController.addComment);

// User-specific routes
router.get('/user/posts', authMiddleware, forumController.getPostsByUser);

module.exports = router;