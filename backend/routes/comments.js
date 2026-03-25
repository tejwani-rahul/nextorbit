const express = require('express');
const router = express.Router({ mergeParams: true });
const { requireAuth } = require('@clerk/express');
const {
  getPostComments,
  createComment,
  voteComment,
  deleteComment,
} = require('../controllers/commentController');

// Public — flat paginated list
router.get('/:postId', getPostComments);

// Authenticated
router.use(requireAuth());

router.post('/:postId', createComment);
router.post('/:id/vote', voteComment);
router.delete('/:id', deleteComment);

module.exports = router;
