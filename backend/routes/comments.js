const express = require('express');
const router = express.Router({ mergeParams: true });
const { requireAuth } = require('@clerk/express');
const {
  getPostComments,
  getCommentReplies,
  createComment,
  toggleLikeComment,
  deleteComment,
} = require('../controllers/commentController');

// GET /api/comments/:postId
// GET /api/comments/:postId/replies/:commentId
router.get('/:postId', getPostComments);
router.get('/:postId/replies/:commentId', getCommentReplies);

router.use(requireAuth());

router.post('/:postId', createComment);
router.post('/:id/like', toggleLikeComment);
router.delete('/:id', deleteComment);

module.exports = router;
