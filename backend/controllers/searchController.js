const Post = require('../models/Post');
const User = require('../models/User');
const Community = require('../models/Community');

/**
 * Global Search Controller
 * 
 * Uses MongoDB $text operator exclusively (index-backed, no COLLSCAN).
 * Tab-based endpoints for independent per-collection pagination.
 */

// @desc    Search top results across all collections (quick preview)
// @route   GET /api/search/top
// @access  Public
exports.searchTop = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }

    const query = q.trim();
    const textSearch = { $text: { $search: query } };
    const scoreProjection = { score: { $meta: 'textScore' } };

    const [posts, users, communities] = await Promise.all([
      Post.find(textSearch, scoreProjection)
        .populate('author', 'fullName username profilePhoto clerkUserId')
        .sort({ score: { $meta: 'textScore' } })
        .limit(3),
      User.find(textSearch, scoreProjection)
        .select('fullName username profilePhoto clerkUserId bio')
        .sort({ score: { $meta: 'textScore' } })
        .limit(3),
      Community.find(textSearch, scoreProjection)
        .populate('creatorId', 'fullName username profilePhoto clerkUserId')
        .sort({ score: { $meta: 'textScore' } })
        .limit(3),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        posts: posts.map(p => p.toJSON()),
        users: users.map(u => u.toJSON()),
        communities: communities.map(c => c.toJSON()),
      },
    });
  } catch (error) {
    console.error('[SEARCH TOP] Error:', error);
    return res.status(500).json({ success: false, message: 'Search failed' });
  }
};

// @desc    Search posts
// @route   GET /api/search/posts
// @access  Public
exports.searchPosts = async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }

    const query = q.trim();
    const textSearch = { $text: { $search: query } };
    const scoreProjection = { score: { $meta: 'textScore' } };
    const skip = (Number(page) - 1) * Number(limit);

    const [posts, total] = await Promise.all([
      Post.find(textSearch, scoreProjection)
        .populate('author', 'fullName username profilePhoto clerkUserId')
        .sort({ score: { $meta: 'textScore' } })
        .skip(skip)
        .limit(Number(limit)),
      Post.countDocuments(textSearch),
    ]);

    return res.status(200).json({
      success: true,
      data: posts.map(p => p.toJSON()),
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('[SEARCH POSTS] Error:', error);
    return res.status(500).json({ success: false, message: 'Search failed' });
  }
};

// @desc    Search users
// @route   GET /api/search/users
// @access  Public
exports.searchUsers = async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }

    const query = q.trim();
    const textSearch = { $text: { $search: query } };
    const scoreProjection = { score: { $meta: 'textScore' } };
    const skip = (Number(page) - 1) * Number(limit);

    const [users, total] = await Promise.all([
      User.find(textSearch, scoreProjection)
        .select('fullName username profilePhoto clerkUserId bio')
        .sort({ score: { $meta: 'textScore' } })
        .skip(skip)
        .limit(Number(limit)),
      User.countDocuments(textSearch),
    ]);

    return res.status(200).json({
      success: true,
      data: users.map(u => u.toJSON()),
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('[SEARCH USERS] Error:', error);
    return res.status(500).json({ success: false, message: 'Search failed' });
  }
};

// @desc    Search communities
// @route   GET /api/search/communities
// @access  Public
exports.searchCommunities = async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }

    const query = q.trim();
    const textSearch = { $text: { $search: query } };
    const scoreProjection = { score: { $meta: 'textScore' } };
    const skip = (Number(page) - 1) * Number(limit);

    const [communities, total] = await Promise.all([
      Community.find(textSearch, scoreProjection)
        .populate('creatorId', 'fullName username profilePhoto clerkUserId')
        .sort({ score: { $meta: 'textScore' } })
        .skip(skip)
        .limit(Number(limit)),
      Community.countDocuments(textSearch),
    ]);

    return res.status(200).json({
      success: true,
      data: communities.map(c => c.toJSON()),
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('[SEARCH COMMUNITIES] Error:', error);
    return res.status(500).json({ success: false, message: 'Search failed' });
  }
};
