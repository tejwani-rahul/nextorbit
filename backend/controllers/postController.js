const Post = require('../models/Post');
const User = require('../models/User');
const Comment = require('../models/Comment');
const { deleteImageFromCloudinary } = require('../utils/cloudinary');

const getPosts = async (req, res) => {
  try {
    const { page = 1, limit = 10, sort = 'latest' } = req.query;
    const skip = (page - 1) * limit;

    let sortOptions = { createdAt: -1 };
    if (sort === 'top') {
      sortOptions = { upvotesCount: -1, createdAt: -1 }; // assuming upvotesCount is a virtual or we populate, but for now createdAt works
    }

    const posts = await Post.find()
      .populate('author', 'fullName profilePhoto clerkUserId')
      .populate({
        path: 'repostOriginal',
        populate: {
          path: 'author',
          select: 'fullName profilePhoto clerkUserId'
        }
      })
      .sort(sortOptions)
      .skip(Number(skip))
      .limit(Number(limit));

    // Self-heal comment counts to ensure replies are accounted for
    for (const p of posts) {
      const actualCount = await Comment.countDocuments({ post: p._id });
      if (p.commentCount !== actualCount) {
        p.commentCount = actualCount;
        await p.save();
      }
    }

    const total = await Post.countDocuments();

    res.status(200).json({
      success: true,
      data: posts,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching posts:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getPostById = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'fullName profilePhoto clerkUserId')
      .populate({
        path: 'repostOriginal',
        populate: {
          path: 'author',
          select: 'fullName profilePhoto clerkUserId'
        }
      });

    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    // Self-heal count & increment views
    let needsSave = false;
    const actualCount = await Comment.countDocuments({ post: post._id });
    if (post.commentCount !== actualCount) {
      post.commentCount = actualCount;
      needsSave = true;
    }
    
    post.views = (post.views || 0) + 1;
    needsSave = true;

    if (needsSave) {
      await post.save();
    }

    res.status(200).json({ success: true, data: post });
  } catch (error) {
    console.error('Error fetching post:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const createPost = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { content, imageUrl, imagePublicId, images } = req.body;

    const post = await Post.create({
      author: user._id,
      content,
      image: {
        url: imageUrl || '',
        publicId: imagePublicId || '',
      },
      images: images || [],
    });

    const populatedPost = await post.populate('author', 'fullName profilePhoto clerkUserId');

    res.status(201).json({ success: true, data: populatedPost });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const createRepost = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { repostCaption } = req.body;
    const originalPostId = req.params.id;

    const originalPost = await Post.findById(originalPostId);
    if (!originalPost) {
      return res.status(404).json({ success: false, message: 'Original post not found' });
    }

    const post = await Post.create({
      author: user._id,
      repostOriginal: originalPostId,
      repostCaption,
    });

    const populatedPost = await Post.findById(post._id)
      .populate('author', 'fullName profilePhoto clerkUserId')
      .populate({
        path: 'repostOriginal',
        populate: {
          path: 'author',
          select: 'fullName profilePhoto clerkUserId'
        }
      });

    res.status(201).json({ success: true, data: populatedPost });
  } catch (error) {
    console.error('Error creating repost:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const deletePost = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    // Verify ownership
    if (post.author.toString() !== user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    if (post.image && post.image.publicId) {
      await deleteImageFromCloudinary(post.image.publicId);
    }
    
    if (post.images && post.images.length > 0) {
      const deletePromises = post.images.map(img => {
        if (img.publicId) return deleteImageFromCloudinary(img.publicId);
        return Promise.resolve();
      });
      await Promise.all(deletePromises);
    }

    // Cascade delete all comments belonging to this post
    await Comment.deleteMany({ post: post._id });

    await post.deleteOne();

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    console.error('Error deleting post:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const toggleLikePost = async (req, res) => {
  try {
    const clerkId = req.auth.userId;
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const { action } = req.body || {}; // Allow an action payload

    const isUpvoted = post.upvotes.includes(user._id);
    const isDownvoted = post.downvotes?.includes(user._id);

    if (action === 'downvote') {
      if (isDownvoted) {
        // Remove downvote (undo)
        post.downvotes = post.downvotes.filter((id) => id.toString() !== user._id.toString());
      } else {
        // Add downvote and remove upvote if exists
        if (!post.downvotes) post.downvotes = [];
        post.downvotes.push(user._id);
        if (isUpvoted) {
          post.upvotes = post.upvotes.filter((id) => id.toString() !== user._id.toString());
        }
      }
    } else {
      // Default: Upvote logic
      if (isUpvoted) {
        // Remove upvote (undo)
        post.upvotes = post.upvotes.filter((id) => id.toString() !== user._id.toString());
      } else {
        // Add upvote and remove downvote if exists
        post.upvotes.push(user._id);
        if (isDownvoted) {
          post.downvotes = post.downvotes.filter((id) => id.toString() !== user._id.toString());
        }
      }
    }

    // Protection to ensure total score >= 0
    let tempScore = post.upvotes.length - (post.downvotes ? post.downvotes.length : 0);
    if (tempScore < 0) {
       // If downvoting pushed it below zero, we nullify this downvote to keep score at 0
       if (action === 'downvote' && !isDownvoted) {
           post.downvotes = post.downvotes.filter((id) => id.toString() !== user._id.toString());
       }
    }


    await post.save();

    res.status(200).json({ success: true, data: { upvotes: post.upvotes, downvotes: post.downvotes || [] } });
  } catch (error) {
    console.error('Error toggling like:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const searchPosts = async (req, res) => {
  try {
    const query = req.query.q;
    if (!query) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }

    const posts = await Post.find({ $text: { $search: query } })
      .populate('author', 'fullName profilePhoto clerkUserId')
      .populate({
        path: 'repostOriginal',
        populate: {
          path: 'author',
          select: 'fullName profilePhoto clerkUserId'
        }
      });

    res.status(200).json({ success: true, data: posts });
  } catch (error) {
    console.error('Error searching posts:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getUserPosts = async (req, res) => {
  try {
     const { clerkId } = req.params;
     const { page = 1, limit = 10, sort = 'latest', timeframe = 'all' } = req.query;

     const user = await User.findOne({ clerkUserId: clerkId });
     if (!user) return res.status(404).json({ success: false, message: 'User not found' });
     
     let query = { author: user._id };
    
     if (timeframe && timeframe !== 'all') {
       const date = new Date();
       if (timeframe === '1w') date.setDate(date.getDate() - 7);
       else if (timeframe === '1m') date.setMonth(date.getMonth() - 1);
       else if (timeframe === '3m') date.setMonth(date.getMonth() - 3);
       else if (timeframe === '6m') date.setMonth(date.getMonth() - 6);
       else if (timeframe === '1y') date.setFullYear(date.getFullYear() - 1);
       query.createdAt = { $gte: date };
     }
    
     let sortOptions = { createdAt: -1 };
     if (sort === 'most_viewed') {
       sortOptions = { views: -1, createdAt: -1 };
     }
    
     const skip = (page - 1) * limit;

     const posts = await Post.find(query)
       .populate('author', 'fullName profilePhoto clerkUserId')
       .populate({
         path: 'repostOriginal',
         populate: {
           path: 'author',
           select: 'fullName profilePhoto clerkUserId'
         }
       })
       .sort(sortOptions)
       .skip(Number(skip))
       .limit(Number(limit));

     for (const p of posts) {
       const actualCount = await Comment.countDocuments({ post: p._id });
       if (p.commentCount !== actualCount) {
          p.commentCount = actualCount;
          await p.save();
       }
     }

     const total = await Post.countDocuments(query);

     res.status(200).json({ 
       success: true, 
       data: posts,
       pagination: {
         total,
         page: Number(page),
         pages: Math.ceil(total / limit),
       }
     });
  } catch (error) {
    console.error('Error fetching user posts:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getPosts,
  getPostById,
  createPost,
  createRepost,
  deletePost,
  toggleLikePost,
  searchPosts,
  getUserPosts,
};
