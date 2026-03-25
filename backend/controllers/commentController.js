const Comment = require('../models/Comment');
const Post = require('../models/Post');
const User = require('../models/User');
const Notification = require('../models/Notification');

const getPostComments = async (req, res) => {
  try {
    const { postId } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;

    const comments = await Comment.find({ post: postId, parentComment: null })
      .populate('author', 'fullName profilePhoto clerkUserId')
      .sort({ createdAt: -1 })
      .skip(Number(skip))
      .limit(Number(limit));

    res.status(200).json({ success: true, data: comments });
  } catch (error) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getCommentReplies = async (req, res) => {
  try {
    const { commentId } = req.params;
    const replies = await Comment.find({ parentComment: commentId })
      .populate('author', 'fullName profilePhoto clerkUserId')
      .sort({ createdAt: 1 }); // Chronological

    res.status(200).json({ success: true, data: replies });
  } catch (error) {
    console.error('Error fetching replies:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const createComment = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { content, parentCommentId } = req.body;
    const postId = req.params.postId;

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    let parentComment = null;
    if (parentCommentId) {
      parentComment = await Comment.findById(parentCommentId);
      if (!parentComment) {
         return res.status(404).json({ success: false, message: 'Parent comment not found' });
      }
    }

    const comment = await Comment.create({
      post: postId,
      author: user._id,
      content,
      parentComment: parentCommentId || null,
    });

    if (parentComment) {
      parentComment.replyCount += 1;
      await parentComment.save();
    }

    // Always increment the post's total comment count
    post.commentCount += 1;
    await post.save();

    const populatedComment = await comment.populate('author', 'fullName profilePhoto clerkUserId');

    // Fire-and-forget REPLY notification (don't notify yourself)
    if (post.author.toString() !== user._id.toString()) {
      Notification.create({
        recipientId: post.author,
        senderId: user._id,
        type: 'REPLY',
        postId: post._id,
        message: `${user.fullName || 'Someone'} commented on your post`,
      }).catch(err => console.error('[NOTIFICATION] REPLY error:', err));
    }

    res.status(201).json({ success: true, data: populatedComment });
  } catch (error) {
    console.error('Error creating comment:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const toggleLikeComment = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });

    const isLiked = comment.likes.includes(user._id);
    if (isLiked) {
      comment.likes = comment.likes.filter((id) => id.toString() !== user._id.toString());
    } else {
      comment.likes.push(user._id);
    }
    await comment.save();

    res.status(200).json({ success: true, data: comment.likes });
  } catch (error) {
    console.error('Error toggling like:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const deleteComment = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });

    if (comment.author.toString() !== user._id.toString()) {
       return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    // Delete comment
    await comment.deleteOne();

    const post = await Post.findById(comment.post);
    
    // Decrease counts
    if (comment.parentComment) {
      const parent = await Comment.findById(comment.parentComment);
      if (parent) {
         parent.replyCount = Math.max(0, parent.replyCount - 1);
         await parent.save();
      }
      
      if (post) {
         post.commentCount = Math.max(0, post.commentCount - 1);
         await post.save();
      }
    } else {
      if (post) {
         post.commentCount = Math.max(0, post.commentCount - 1);
         
         // If a root comment is deleted, its direct replies are also deleted
         const repliesCount = await Comment.countDocuments({ parentComment: comment._id });
         post.commentCount = Math.max(0, post.commentCount - repliesCount);
         await post.save();
      }
    }

    // Also delete any replies to this comment
    await Comment.deleteMany({ parentComment: comment._id });

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    console.error('Error deleting comment:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getPostComments,
  getCommentReplies,
  createComment,
  toggleLikeComment,
  deleteComment,
};
