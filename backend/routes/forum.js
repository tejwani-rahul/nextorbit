const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const forumController = require('../controllers/forumController');
const authMiddleware = require('../middleware/authMiddleware');

// Multer configuration for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substring(7)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Public routes (no auth required)
router.get('/posts', forumController.getPosts);
router.get('/posts/:postId', forumController.getPost);
router.get('/posts/:postId/replies', forumController.getRepliesForPost);

// Protected routes (auth required)
router.post('/posts', authMiddleware, forumController.createPost);
router.delete('/posts/:postId', authMiddleware, forumController.deletePost);
router.post('/posts/:postId/like', authMiddleware, forumController.likePost);
router.post('/posts/:postId/share', authMiddleware, forumController.sharePost);

router.post('/upload', authMiddleware, upload.single('image'), forumController.uploadImage);

router.post('/posts/:postId/replies', authMiddleware, forumController.addReply);
router.delete('/replies/:replyId', authMiddleware, forumController.deleteReply);
router.post('/replies/:replyId/like', authMiddleware, forumController.likeReply);

router.post('/replies/:replyId/comments', authMiddleware, forumController.addComment);
router.delete('/comments/:commentId', authMiddleware, forumController.deleteComment);

// User-specific routes
router.get('/user/posts', authMiddleware, forumController.getPostsByUser);

module.exports = router;