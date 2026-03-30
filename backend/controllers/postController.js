const Post = require('../models/Post');
const User = require('../models/User');
const Comment = require('../models/Comment');
const Community = require('../models/Community');
const CommunityFollower = require('../models/CommunityFollower');
const Notification = require('../models/Notification');
const { deleteImageFromCloudinary } = require('../utils/cloudinary');
const { getClerkUserIdFromRequest } = require('../middleware/authMiddleware');

// Shared populate options for community context on posts
const communityPopulate = { path: 'communityId', select: 'name slug avatar memberCount' };
const authorPopulate = { path: 'author', select: 'fullName username profilePhoto clerkUserId' };
const repostPopulate = {
  path: 'repostOriginal',
  populate: [
    { path: 'author', select: 'fullName username profilePhoto clerkUserId' },
    { path: 'communityId', select: 'name slug avatar memberCount' },
  ],
};

const getAuthenticatedClerkId = async (req) => {
  if (req.clerkUser?.id) {
    return req.clerkUser.id;
  }

  return getClerkUserIdFromRequest(req);
};

const dedupeObjectIdArray = (ids = []) => {
  const seen = new Set();
  return ids.filter((id) => {
    const key = id.toString();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

const hasObjectId = (ids = [], targetId) => {
  if (!targetId) return false;
  return ids.some((id) => id.toString() === targetId.toString());
};

const getTopRankedPostIds = async ({ filter, skip, limit }) => {
  const ranked = await Post.aggregate([
    { $match: filter },
    {
      $addFields: {
        upvotesCount: { $size: { $ifNull: ['$upvotes', []] } },
        downvotesCount: { $size: { $ifNull: ['$downvotes', []] } },
      },
    },
    {
      $addFields: {
        voteScore: { $subtract: ['$upvotesCount', '$downvotesCount'] },
      },
    },
    { $sort: { voteScore: -1, upvotesCount: -1, createdAt: -1 } },
    { $skip: skip },
    { $limit: limit },
    { $project: { _id: 1 } },
  ]);

  return ranked.map((doc) => doc._id);
};

const getPopulatedPostsByOrderedIds = async (orderedIds = []) => {
  if (orderedIds.length === 0) {
    return [];
  }

  const fetchedPosts = await Post.find({ _id: { $in: orderedIds } })
    .populate(authorPopulate)
    .populate(repostPopulate)
    .populate(communityPopulate);

  const postMap = new Map(fetchedPosts.map((postDoc) => [postDoc._id.toString(), postDoc]));
  return orderedIds
    .map((postId) => postMap.get(postId.toString()))
    .filter(Boolean);
};

const getTopRankedPosts = async ({ filter, skip, limit }) => {
  const orderedIds = await getTopRankedPostIds({ filter, skip, limit });
  return getPopulatedPostsByOrderedIds(orderedIds);
};

const getPosts = async (req, res) => {
  try {
    const { page = 1, limit = 10, sort = 'latest' } = req.query;
    const pageNumber = Number(page) || 1;
    const limitNumber = Number(limit) || 10;
    const skip = (pageNumber - 1) * limitNumber;

    let sortOptions = { createdAt: -1 };
    if (sort === 'top') {
      sortOptions = null;
    }

    let filter = {};
    const clerkUserId = await getAuthenticatedClerkId(req);
    if (clerkUserId) {
      const user = await User.findOne({ clerkUserId });
      if (user) {
        const followed = await CommunityFollower.find({ userId: user._id }).select('communityId');
        const followedIds = followed.map(f => f.communityId);
        filter = {
          $or: [
            { communityId: null },
            { communityId: { $in: followedIds } },
          ],
        };
      }
    }

    let posts = [];
    if (sort === 'top') {
      posts = await getTopRankedPosts({ filter, skip, limit: limitNumber });
    } else {
      posts = await Post.find(filter)
        .populate(authorPopulate)
        .populate(repostPopulate)
        .populate(communityPopulate)
        .sort(sortOptions)
        .skip(skip)
        .limit(limitNumber);
    }

    const total = await Post.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: posts,
      pagination: {
        total,
        page: pageNumber,
        pages: Math.ceil(total / limitNumber),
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
      .populate(authorPopulate)
      .populate(repostPopulate)
      .populate(communityPopulate);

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
    const clerkId = await getAuthenticatedClerkId(req);
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { content, imageUrl, imagePublicId, images, communityId } = req.body;

    // Validate community if provided
    let validCommunityId = null;
    if (communityId) {
      const community = await Community.findById(communityId);
      if (!community) {
        return res.status(404).json({ success: false, message: 'Community not found' });
      }
      validCommunityId = community._id;
    }

    const post = await Post.create({
      author: user._id,
      content,
      image: {
        url: imageUrl || '',
        publicId: imagePublicId || '',
      },
      images: images || [],
      communityId: validCommunityId,
    });

    const populatedPost = await Post.findById(post._id)
      .populate(authorPopulate)
      .populate(communityPopulate);

    res.status(201).json({ success: true, data: populatedPost });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const createRepost = async (req, res) => {
  try {
    const clerkId = await getAuthenticatedClerkId(req);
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
      .populate(authorPopulate)
      .populate(repostPopulate)
      .populate(communityPopulate);

    res.status(201).json({ success: true, data: populatedPost });
  } catch (error) {
    console.error('Error creating repost:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const deletePost = async (req, res) => {
  try {
    const clerkId = await getAuthenticatedClerkId(req);
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    // Verify ownership: author OR community admin
    const isAuthor = post.author.toString() === user._id.toString();
    let isCommunityAdmin = false;
    if (!isAuthor && post.communityId) {
      const community = await Community.findById(post.communityId);
      if (community && community.creatorId.toString() === user._id.toString()) {
        isCommunityAdmin = true;
      }
    }

    if (!isAuthor && !isCommunityAdmin) {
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
    const clerkId = await getAuthenticatedClerkId(req);
    const user = await User.findOne({ clerkUserId: clerkId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const { action } = req.body || {}; // Allow an action payload

    post.upvotes = dedupeObjectIdArray(post.upvotes || []);
    post.downvotes = dedupeObjectIdArray(post.downvotes || []);

    const isUpvoted = hasObjectId(post.upvotes, user._id);
    const isDownvoted = hasObjectId(post.downvotes || [], user._id);

    let updateQuery = {};

    if (action === 'downvote') {
      if (isDownvoted) {
        // Remove downvote (undo)
        updateQuery = { $pull: { downvotes: user._id } };
      } else {
        // Add downvote and remove upvote if exists
        updateQuery = { 
          $addToSet: { downvotes: user._id },
          $pull: { upvotes: user._id }
        };
      }
    } else {
      // Default: Upvote logic
      if (isUpvoted) {
        // Remove upvote (undo)
        updateQuery = { $pull: { upvotes: user._id } };
      } else {
        // Add upvote and remove downvote if exists
        updateQuery = { 
          $addToSet: { upvotes: user._id },
          $pull: { downvotes: user._id }
        };
      }
    }

    const updatedPost = await Post.findByIdAndUpdate(
      req.params.id,
      updateQuery,
      { new: true, runValidators: true }
    );

    // Fire-and-forget LIKE notification (only on new upvotes, not self-likes)
    if (!isUpvoted && action !== 'downvote' && post.author.toString() !== user._id.toString()) {
      Notification.create({
        recipientId: post.author,
        senderId: user._id,
        type: 'LIKE',
        postId: post._id,
        message: `${user.fullName || 'Someone'} upvoted your post`,
      }).catch(err => console.error('[NOTIFICATION] LIKE error:', err));
    }

    res.status(200).json({ success: true, data: { upvotes: updatedPost.upvotes, downvotes: updatedPost.downvotes || [] } });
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
      .populate(authorPopulate)
      .populate(repostPopulate)
      .populate(communityPopulate);

    res.status(200).json({ success: true, data: posts });
  } catch (error) {
    console.error('Error searching posts:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getUserPosts = async (req, res) => {
  try {
     const { clerkId } = req.params;
     const { page = 1, limit = 10, sort = 'latest', timeframe = 'all', type = 'posts' } = req.query;
  const pageNumber = Number(page) || 1;
  const limitNumber = Number(limit) || 10;
  const skip = (pageNumber - 1) * limitNumber;

     const user = await User.findOne({ clerkUserId: clerkId });
     if (!user) return res.status(404).json({ success: false, message: 'User not found' });
     
     let query = {};
     if (type === 'upvoted') {
       query = { upvotes: user._id };
     } else {
       query = { author: user._id };
     }
    
     if (timeframe && timeframe !== 'all') {
       const date = new Date();
       if (timeframe === '1w') date.setDate(date.getDate() - 7);
       else if (timeframe === '1m') date.setMonth(date.getMonth() - 1);
       else if (timeframe === '3m') date.setMonth(date.getMonth() - 3);
       else if (timeframe === '6m') date.setMonth(date.getMonth() - 6);
       else if (timeframe === '1y') date.setFullYear(date.getFullYear() - 1);
       query.createdAt = { $gte: date };
     }
    
     const sortOptions = sort === 'most_viewed'
       ? { views: -1, createdAt: -1 }
       : { createdAt: -1 };

     const posts = sort === 'top'
       ? await getTopRankedPosts({ filter: query, skip, limit: limitNumber })
       : await Post.find(query)
         .populate(authorPopulate)
         .populate(repostPopulate)
         .populate(communityPopulate)
         .sort(sortOptions)
         .skip(skip)
         .limit(limitNumber);

     const total = await Post.countDocuments(query);

     res.status(200).json({ 
       success: true, 
       data: posts,
       pagination: {
         total,
         page: pageNumber,
         pages: Math.ceil(total / limitNumber),
       }
     });
  } catch (error) {
    console.error('Error fetching user posts:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Community-specific feed
const getCommunityPosts = async (req, res) => {
  try {
    const { communityId } = req.params;
    const { page = 1, limit = 10, sort = 'latest', timeframe = 'all' } = req.query;
    const pageNumber = Number(page) || 1;
    const limitNumber = Number(limit) || 10;
    const skip = (pageNumber - 1) * limitNumber;

    const community = await Community.findById(communityId);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    const sortOptions = { createdAt: -1 };

    const filter = { communityId };

    if (timeframe && timeframe !== 'all') {
      const date = new Date();
      if (timeframe === '1w') date.setDate(date.getDate() - 7);
      else if (timeframe === '1m') date.setMonth(date.getMonth() - 1);
      else if (timeframe === '3m') date.setMonth(date.getMonth() - 3);
      else if (timeframe === '6m') date.setMonth(date.getMonth() - 6);
      else if (timeframe === '1y') date.setFullYear(date.getFullYear() - 1);
      filter.createdAt = { $gte: date };
    }

    const posts = sort === 'top'
      ? await getTopRankedPosts({ filter, skip, limit: limitNumber })
      : await Post.find(filter)
        .populate(authorPopulate)
        .populate(repostPopulate)
        .populate(communityPopulate)
        .sort(sortOptions)
        .skip(skip)
        .limit(limitNumber);

    const total = await Post.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: posts,
      pagination: {
        total,
        page: pageNumber,
        pages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    console.error('Error fetching community posts:', error);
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
  getCommunityPosts,
};
