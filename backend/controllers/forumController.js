const Post = require('../models/Post');
const Reply = require('../models/Reply');
const Comment = require('../models/Comment');

// Helper function to get user ID from req.user
const getUserId = (req) => {
  // Check if req.user exists and has either _id or id property
  if (!req.user) {
    console.error('[FORUM CONTROLLER] req.user is undefined');
    return null;
  }
  
  // MongoDB documents use _id, but some libraries might expose it as id
  const userId = req.user._id || req.user.id;
  
  if (!userId) {
    console.error('[FORUM CONTROLLER] No user ID found in req.user:', req.user);
    return null;
  }
  
  // Convert ObjectId to string if necessary
  // This handles both string and ObjectId types safely
  const userIdString = typeof userId === 'string' ? userId : userId.toString();
  
  return userIdString;
};

// CREATE POST    
exports.createPost = async (req, res) => {
    try {
        const { title, content, imageUrl } = req.body;
        
        // Get user ID
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database. Please sync your account first.' 
            });
        }
        
        const post = await Post.create({
            title,
            content,
            imageUrl,
            authorId: userId // Use the correct user ID
        });
        
        // Populate author information in response
        const populatedPost = await Post.findById(post._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
            
        res.status(201).json(populatedPost);
    } catch (err) {
        console.error('[CREATE POST ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// GET POSTS - FIXED VERSION (no replies population since Post model doesn't have replies field)
exports.getPosts = async (req, res) => {
  try {
    console.log('[GET POSTS] Fetching posts...');
    
    // First get all posts with sharedFrom populated
    const posts = await Post.find()
      .populate('authorId', 'fullName email profilePhoto clerkUserId')
      .populate({
        path: 'sharedFrom',
        populate: { path: 'authorId', select: 'fullName email profilePhoto clerkUserId' }
      })
      .sort({ createdAt: -1 });

    console.log(`[GET POSTS] Found ${posts.length} posts`);
    
    // For each post, get its replies separately
    const postsWithReplies = await Promise.all(
      posts.map(async (post) => {
        try {
          // Get replies for this post
          const replies = await Reply.find({ postId: post._id })
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .sort({ createdAt: -1 });

          // For each reply, get its comments
          const repliesWithComments = await Promise.all(
            replies.map(async (reply) => {
              const comments = await Comment.find({ replyId: reply._id })
                .populate('authorId', 'fullName email profilePhoto clerkUserId')
                .sort({ createdAt: -1 });
              
              return {
                ...reply.toObject(),
                comments: comments
              };
            })
          );

          return {
            ...post.toObject(),
            replies: repliesWithComments
          };
        } catch (err) {
          console.error(`[GET POSTS] Error processing post ${post._id}:`, err.message);
          return {
            ...post.toObject(),
            replies: [],
            error: 'Failed to load replies'
          };
        }
      })
    );

    res.json(postsWithReplies);
    
  } catch (err) {
    console.error('[GET POSTS ERROR]', err.message);
    
    // Fallback: return posts without replies
    try {
      console.log('[GET POSTS] Falling back to posts only...');
      const posts = await Post.find()
        .populate('authorId', 'fullName email profilePhoto clerkUserId')
        .populate({
          path: 'sharedFrom',
          populate: { path: 'authorId', select: 'fullName email profilePhoto clerkUserId' }
        })
        .sort({ createdAt: -1 });
      res.json(posts);
    } catch (fallbackErr) {
      res.status(500).json({ 
        message: 'Error fetching posts',
        error: fallbackErr.message 
      });
    }
  }
};

// ADD REPLY - UPDATED to also update Post model if needed
exports.addReply = async (req, res) => {
    try {
        const { content } = req.body;
        
        // Get user ID
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        // Create the reply
        const reply = await Reply.create({
            postId: req.params.postId,
            content,
            authorId: userId
        });
        
        // Populate author information in response
        const populatedReply = await Reply.findById(reply._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
            
        res.status(201).json(populatedReply);
    } catch (err) {
        console.error('[ADD REPLY ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// ADD COMMENT - UPDATED to also update Reply model if needed
exports.addComment = async (req, res) => {
    try {
        const { content } = req.body;
        
        // Get user ID
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        // Create the comment
        const comment = await Comment.create({
            replyId: req.params.replyId,
            content,
            authorId: userId
        });
        
        // Populate author information in response
        const populatedComment = await Comment.findById(comment._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
            
        res.status(201).json(populatedComment);
    } catch (err) {
        console.error('[ADD COMMENT ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// LIKE/UNLIKE POST
exports.likePost = async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId);
        
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }
        
        // Get user ID
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        // Check if user already liked the post (compare strings to avoid ObjectId issues)
        const hasLiked = post.likes.some(like => like.toString() === userId);
        
        if (hasLiked) {
            post.likes = post.likes.filter(like => like.toString() !== userId);
        } else {
            post.likes.push(userId);
        }

        await post.save();
        
        // Get updated post with populated data
        const updatedPost = await Post.findById(post._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
            
        res.json(updatedPost);
    } catch (err) {
        console.error('[LIKE POST ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// LIKE/UNLIKE REPLY
exports.likeReply = async (req, res) => {
    try {
        const reply = await Reply.findById(req.params.replyId);
        
        if (!reply) {
            return res.status(404).json({ message: 'Reply not found' });
        }
        
        // Get user ID
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        // Check if user already liked the reply (compare strings to avoid ObjectId issues)
        const hasLiked = reply.likes.some(like => like.toString() === userId);
        
        if (hasLiked) {
            reply.likes = reply.likes.filter(like => like.toString() !== userId);
        } else {
            reply.likes.push(userId);
        }

        await reply.save();
        
        // Get updated reply with populated data
        const updatedReply = await Reply.findById(reply._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
            
        res.json(updatedReply);
    } catch (err) {
        console.error('[LIKE REPLY ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// GET SINGLE POST with replies and comments
exports.getPost = async (req, res) => {
    try {
        // Get the post
        const post = await Post.findById(req.params.postId)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
            
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }
        
        // Get replies for this post
        const replies = await Reply.find({ postId: post._id })
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .sort({ createdAt: -1 });

        // Get comments for each reply
        const repliesWithComments = await Promise.all(
            replies.map(async (reply) => {
                const comments = await Comment.find({ replyId: reply._id })
                    .populate('authorId', 'fullName email profilePhoto clerkUserId')
                    .sort({ createdAt: -1 });
                
                return {
                    ...reply.toObject(),
                    comments: comments
                };
            })
        );

        // Combine post with replies
        const postWithReplies = {
            ...post.toObject(),
            replies: repliesWithComments
        };
        
        res.json(postWithReplies);
    } catch (err) {
        console.error('[GET POST ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// DELETE POST
exports.deletePost = async (req, res) => {
    try {
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        const post = await Post.findById(req.params.postId);
        
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }
        
        // Check if user is the author
        if (post.authorId.toString() !== userId.toString()) {
            return res.status(403).json({ message: 'Not authorized to delete this post' });
        }
        
        // Delete all replies associated with this post
        const replies = await Reply.find({ postId: post._id });
        const replyIds = replies.map(reply => reply._id);
        
        // Delete all comments associated with these replies
        await Comment.deleteMany({ replyId: { $in: replyIds } });
        
        // Delete all replies
        await Reply.deleteMany({ postId: post._id });
        
        // Delete the post
        await Post.findByIdAndDelete(req.params.postId);
        
        res.json({ 
            success: true,
            message: 'Post deleted successfully',
            deletedPostId: post._id,
            deletedRepliesCount: replies.length
        });
    } catch (err) {
        console.error('[DELETE POST ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// GET POSTS BY USER
exports.getPostsByUser = async (req, res) => {
    try {
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        const posts = await Post.find({ authorId: userId })
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .populate({
                path: 'sharedFrom',
                populate: { path: 'authorId', select: 'fullName email profilePhoto clerkUserId' }
            })
            .sort({ createdAt: -1 });
            
        res.json(posts);
    } catch (err) {
        console.error('[GET POSTS BY USER ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// GET REPLIES FOR POST
exports.getRepliesForPost = async (req, res) => {
    try {
        const replies = await Reply.find({ postId: req.params.postId })
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .sort({ createdAt: -1 });
            
        res.json(replies);
    } catch (err) {
        console.error('[GET REPLIES FOR POST ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// UPLOAD IMAGE
exports.uploadImage = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ 
                success: false,
                message: 'No file uploaded' 
            });
        }

        // Use relative URL instead of hardcoded localhost - works for all IPs/domains
        const imageUrl = `/uploads/${req.file.filename}`;
        console.log('[UPLOAD IMAGE] Success:', {
            filename: req.file.filename,
            size: req.file.size,
            url: imageUrl
        });
        
        res.json({ 
            success: true,
            url: imageUrl,
            filename: req.file.filename,
            message: 'Image uploaded successfully'
        });
    } catch (err) {
        console.error('[UPLOAD IMAGE ERROR]', err);
        res.status(500).json({ 
            success: false,
            message: 'Image upload failed: ' + err.message 
        });
    }
};

// SHARE POST - Create a new post that references the original
exports.sharePost = async (req, res) => {
    try {
        console.log('\n');
        console.log('✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓');
        console.log('[SHARE POST] ========== POST REQUEST RECEIVED ==========');
        console.log(`[SHARE POST] URL: /forum/posts/${req.params.postId}/share`);
        console.log('[SHARE POST] Method:', req.method);
        console.log('[SHARE POST] Params:', JSON.stringify(req.params));
        console.log('[SHARE POST] Body:', JSON.stringify(req.body));
        console.log('[SHARE POST] Auth Header:', req.get('Authorization') ? 'Bearer ***' : 'none');
        console.log('✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓');
        
        const { postId } = req.params;
        const { content } = req.body;
        
        console.log('[SHARE POST] Step 1: Extracting user ID...');
        const userId = getUserId(req);
        const userIdDisplay = userId && typeof userId === 'string' 
          ? userId.substring(0, 10) + '...' 
          : 'NOT FOUND';
        console.log('[SHARE POST] Step 2: User ID:', userIdDisplay);
        
        if (!userId) {
            console.error('[SHARE POST] ✗ User ID not found - returning 401');
            return res.status(401).json({ 
                success: false,
                message: 'User not found. Please sign in.' 
            });
        }

        // Validate postId format
        if (!postId || postId.length !== 24) {
            console.error('[SHARE POST] ✗ Invalid postId format:', postId);
            return res.status(400).json({ 
                success: false,
                message: 'Invalid post ID format' 
            });
        }

        // Get the original post
        console.log('[SHARE POST] Step 3: Finding original post...');
        const originalPost = await Post.findById(postId);
        console.log('[SHARE POST] Step 4: Original post found:', !!originalPost);
        
        if (!originalPost) {
            console.error('[SHARE POST] ✗ Original post not found');
            return res.status(404).json({ 
                success: false,
                message: 'Original post not found' 
            });
        }

        // Create a new post that shares the original
        console.log('[SHARE POST] Step 5: Creating shared post...');
        const shareData = {
            title: `Shared: ${originalPost.title}`,
            content: content || originalPost.content,
            authorId: userId,
            isShared: true,
            sharedFrom: postId
        };
        
        const sharedPost = await Post.create(shareData);
        console.log('[SHARE POST] Step 6: ✓ Shared post created:', sharedPost._id);

        // Populate the shared post with author info
        console.log('[SHARE POST] Step 7: Populating author info...');
        let populatedPost = await Post.findById(sharedPost._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId');
        
        console.log('[SHARE POST] Step 8: ✓ Author populated');

        // Populate the original post reference
        if (populatedPost.sharedFrom) {
            console.log('[SHARE POST] Step 9: Populating original post reference...');
            await populatedPost.populate('sharedFrom', 'title content imageUrl authorId createdAt');
            
            if (populatedPost.sharedFrom && populatedPost.sharedFrom.authorId) {
                console.log('[SHARE POST] Step 10: Populating original author...');
                await populatedPost.populate({
                    path: 'sharedFrom.authorId',
                    select: 'fullName email profilePhoto clerkUserId'
                });
            }
            console.log('[SHARE POST] Step 11: ✓ Original post populated');
        }

        console.log('[SHARE POST] Step 12: Sending 201 response...');
        console.log('✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓');
        return res.status(201).json(populatedPost);
        
    } catch (err) {
        console.error('\n✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗');
        console.error('[SHARE POST ERROR] Exception caught!');
        console.error('[SHARE POST ERROR] Type:', err.name);
        console.error('[SHARE POST ERROR] Message:', err.message);
        console.error('[SHARE POST ERROR] Stack:', err.stack);
        console.error('✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗✗\n');
        
        return res.status(500).json({ 
            success: false,
            message: err.message || 'Internal server error'
        });
    }
};

// DELETE REPLY
exports.deleteReply = async (req, res) => {
    try {
        const { replyId } = req.params;
        const userId = getUserId(req);
        
        if (!userId) {
            return res.status(401).json({ message: 'User not found' });
        }

        const reply = await Reply.findById(replyId);
        if (!reply) {
            return res.status(404).json({ message: 'Reply not found' });
        }

        // Check if user is the author
        if (reply.authorId.toString() !== userId.toString()) {
            return res.status(403).json({ message: 'Not authorized to delete this reply' });
        }

        // Delete associated comments
        await Comment.deleteMany({ replyId: replyId });

        // Delete the reply
        await Reply.findByIdAndDelete(replyId);

        res.json({ 
            success: true,
            message: 'Reply deleted',
            deletedReplyId: replyId
        });
    } catch (err) {
        console.error('[DELETE REPLY ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// DELETE COMMENT
exports.deleteComment = async (req, res) => {
    try {
        const { commentId } = req.params;
        const userId = getUserId(req);
        
        if (!userId) {
            return res.status(401).json({ message: 'User not found' });
        }

        const comment = await Comment.findById(commentId);
        if (!comment) {
            return res.status(404).json({ message: 'Comment not found' });
        }

        // Check if user is the author
        if (comment.authorId.toString() !== userId.toString()) {
            return res.status(403).json({ message: 'Not authorized to delete this comment' });
        }

        // Delete the comment
        await Comment.findByIdAndDelete(commentId);

        res.json({ 
            success: true,
            message: 'Comment deleted',
            deletedCommentId: commentId
        });
    } catch (err) {
        console.error('[DELETE COMMENT ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// GET USERS WHO LIKED A POST
exports.getLikesForPost = async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId)
            .populate('likes', 'fullName email profilePhoto clerkUserId');
        
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }
        
        // Return only the likes array with user info
        res.json({
            postId: post._id,
            likeCount: post.likes.length,
            users: post.likes || []
        });
    } catch (err) {
        console.error('[GET LIKES ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};

// EDIT POST
exports.editPost = async (req, res) => {
    try {
        const { content, imageUrl } = req.body;
        const postId = req.params.postId;
        
        // Get user ID
        const userId = getUserId(req);
        if (!userId) {
            return res.status(401).json({ 
                message: 'User not found in database.' 
            });
        }
        
        // Find the post
        const post = await Post.findById(postId);
        if (!post) {
            return res.status(404).json({ message: 'Post not found' });
        }
        
        // Check if user is the author
        if (post.authorId.toString() !== userId.toString()) {
            return res.status(403).json({ message: 'Not authorized to edit this post' });
        }
        
        // Update fields
        if (content !== undefined && content.trim() !== '') {
            post.content = content;
        }
        if (imageUrl !== undefined) {
            post.imageUrl = imageUrl;
        }
        
        await post.save();
        
        // Return updated post with populated author
        const updatedPost = await Post.findById(post._id)
            .populate('authorId', 'fullName email profilePhoto clerkUserId')
            .exec();
        
        res.json(updatedPost);
    } catch (err) {
        console.error('[EDIT POST ERROR]', err);
        res.status(500).json({ message: err.message });
    }
};