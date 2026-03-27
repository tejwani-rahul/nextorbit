const Comment = require('../models/Comment');
const Post = require('../models/Post');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { getClerkUserIdFromRequest } = require('../middleware/authMiddleware');

// Backend regex (Node.js supports lookbehinds — safe here)
const MENTION_REGEX = /(?<![\w.])@([a-zA-Z0-9_]+)/g;

const getAuthenticatedClerkId = async (req) => {
  if (req.clerkUser?.id) {
    return req.clerkUser.id;
  }

  return getClerkUserIdFromRequest(req);
};

/**
 * GET /api/comments/:postId
 * Flat, paginated, chronological.
 */
const getPostComments = async (req, res) => {
  try {
    const { postId } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;

    const [comments, total] = await Promise.all([
      Comment.find({ post: postId })
        .populate('author', '_id username fullName profilePhoto clerkUserId')
        .populate('mentions', 'username clerkUserId')
        .sort({ createdAt: 1 })
        .skip(Number(skip))
        .limit(Number(limit)),
      Comment.countDocuments({ post: postId }),
    ]);

    const hasMore = skip + comments.length < total;

    res.status(200).json({ success: true, data: comments, hasMore, total });
  } catch (error) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * POST /api/comments/:postId
 * Accepts { content, parentId }. Backend extracts mentions, validates, notifies.
 */
const createComment = async (req, res) => {
  try {
    const clerkId = await getAuthenticatedClerkId(req);
    if (!clerkId) {
      return res.status(401).json({ success: false, message: 'Not authenticated. Please sign in.' });
    }

    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { content, parentId } = req.body;
    const postId = req.params.postId;

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    // Enforce 1-level depth
    let finalParentId = null;
    if (parentId) {
      const parentComment = await Comment.findById(parentId);
      if (parentComment) {
        finalParentId = parentComment.parentId ? parentComment.parentId : parentComment._id;
      }
    }

    // --- Mention extraction ---
    const matches = [...content.matchAll(MENTION_REGEX)];
    const usernames = [...new Set(matches.map((m) => m[1]))];

    let mentionIds = [];
    let taggedUsers = [];
    if (usernames.length > 0) {
      taggedUsers = await User.find({ username: { $in: usernames } }, '_id username');
      mentionIds = taggedUsers.map((u) => u._id);
    }

    const comment = await Comment.create({
      post: postId,
      author: user._id,
      content,
      mentions: mentionIds,
      parentId: finalParentId,
    });

    post.commentCount += 1;
    await post.save();

    const populatedComment = await comment.populate('author', '_id username fullName profilePhoto clerkUserId');

    // --- Notifications ---
    // REPLY notification to post author (don't notify yourself)
    if (post.author.toString() !== user._id.toString()) {
      Notification.create({
        recipientId: post.author,
        senderId: user._id,
        type: 'REPLY',
        postId: post._id,
        commentId: comment._id,
        message: `@${user.username || user.fullName?.replace(/\s+/g, '') || 'Someone'} commented on your post`,
      }).catch((err) => console.error('[NOTIFICATION] REPLY error:', err));
    }

    // MENTION notifications (filter out self-tags and post author who already got REPLY)
    const usersToNotify = taggedUsers.filter(
      (u) => !u._id.equals(user._id) && !u._id.equals(post.author)
    );
    for (const taggedUser of usersToNotify) {
      Notification.create({
        recipientId: taggedUser._id,
        senderId: user._id,
        type: 'MENTION',
        postId: post._id,
        commentId: comment._id,
        message: `@${user.username || user.fullName?.replace(/\s+/g, '') || 'Someone'} mentioned you in a comment`,
      }).catch((err) => console.error('[NOTIFICATION] MENTION error:', err));
    }

    res.status(201).json({ success: true, data: populatedComment });
  } catch (error) {
    console.error('Error creating comment:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const voteComment = async (req, res) => {
  try {
    const clerkId = await getAuthenticatedClerkId(req);
    if (!clerkId) {
      return res.status(401).json({ success: false, message: 'Not authenticated. Please sign in.' });
    }

    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });

    const { type } = req.body; // 'up', 'down', 'none'
    const userId = user._id;

    // Reset user's vote
    comment.upvotes = comment.upvotes.filter((id) => id.toString() !== userId.toString());
    comment.downvotes = comment.downvotes.filter((id) => id.toString() !== userId.toString());

    // Apply new vote
    if (type === 'up') {
      comment.upvotes.push(userId);
    } else if (type === 'down') {
      comment.downvotes.push(userId);
    }

    comment.score = comment.upvotes.length - comment.downvotes.length;
    await comment.save();

    res.status(200).json({ success: true, data: { upvotes: comment.upvotes, downvotes: comment.downvotes, score: comment.score } });
  } catch (error) {
    console.error('Error voting on comment:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const deleteComment = async (req, res) => {
  try {
    const clerkId = await getAuthenticatedClerkId(req);
    if (!clerkId) {
      return res.status(401).json({ success: false, message: 'Not authenticated. Please sign in.' });
    }

    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });

    if (comment.author.toString() !== user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    await comment.deleteOne();

    const post = await Post.findById(comment.post);
    if (post) {
      if (!comment.parentId) {
        // Root comment, cascade delete children
        const repliesCount = await Comment.countDocuments({ parentId: comment._id });
        await Comment.deleteMany({ parentId: comment._id });
        post.commentCount = Math.max(0, post.commentCount - 1 - repliesCount);
      } else {
        post.commentCount = Math.max(0, post.commentCount - 1);
      }
      await post.save();
    }

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    console.error('Error deleting comment:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getPostComments,
  createComment,
  voteComment,
  deleteComment,
};
