const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const forumController = require('../controllers/forumController');
const authMiddleware = require('../middleware/authMiddleware');

// ============================================
// Forum Routes Middleware Stack
// ============================================

// Log all forum requests
router.use((req, res, next) => {
  console.log(`\n[FORUM] ${req.method} ${req.path}`);
  if (req.method !== 'OPTIONS') {
    console.log(`[FORUM] Body:`, req.body);
    console.log(`[FORUM] Headers auth:`, req.get('Authorization') ? 'Bearer ***' : 'none');
  }
  next();
});

// Explicit OPTIONS handler for forum routes (responds without further processing)
router.options('*', (req, res) => {
  console.log(`[FORUM OPTIONS] Preflight for ${req.path}`);
  res.header('Access-Control-Allow-Origin', 'http://localhost:5173');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Cache-Control');
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Vary', 'Origin');
  console.log(`[FORUM OPTIONS] Sent 204 for ${req.path}`);
  res.sendStatus(204);
});

// Multer configuration for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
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
router.get('/posts/:postId/likes', forumController.getLikesForPost);

// Protected routes (auth required)
router.post('/posts', authMiddleware, forumController.createPost);
router.put('/posts/:postId', authMiddleware, forumController.editPost);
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
