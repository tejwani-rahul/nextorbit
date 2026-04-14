const Community = require('../models/Community');
const CommunityFollower = require('../models/CommunityFollower');
const User = require('../models/User');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const { deleteImageFromCloudinary } = require('../utils/cloudinary');
const slugify = require('slugify');

const normalizeImagePayload = (value, fieldName) => {
  // Explicit removal: allow null/undefined to clear an image
  if (value == null) {
    return { url: '', publicId: '' };
  }

  // Reject invalid types instead of silently coercing to empty
  if (typeof value !== 'object' || Array.isArray(value)) {
    const error = new Error(`${fieldName} must be null or an object with non-empty url and publicId`);
    error.statusCode = 400;
    throw error;
  }

  const { url, publicId } = value;
  const normalizedUrl = typeof url === 'string' ? url.trim() : '';
  const normalizedPublicId = typeof publicId === 'string' ? publicId.trim() : '';

  if (!normalizedUrl || !normalizedPublicId) {
    const error = new Error(`${fieldName} must include non-empty url and publicId`);
    error.statusCode = 400;
    throw error;
  }

  return {
    url: normalizedUrl,
    publicId: normalizedPublicId,
  };
};

// @desc    Get all communities (with optional search)
// @route   GET /api/communities
// @access  Public
exports.getCommunities = async (req, res) => {
  try {
    const { page = 1, limit = 20, q } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const filter = {};
    if (q && q.trim()) {
      filter.$text = { $search: q.trim() };
    }

    const [communities, total] = await Promise.all([
      Community.find(filter)
        .populate('creatorId', 'fullName username profilePhoto clerkUserId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Community.countDocuments(filter),
    ]);

    // If user is authenticated, check which communities they follow
    let followedIds = [];
    if (req.user) {
      const followed = await CommunityFollower.find({ userId: req.user._id }).select('communityId');
      followedIds = followed.map(f => f.communityId.toString());
    }

    const data = communities.map(c => ({
      ...c.toJSON(),
      isFollowing: followedIds.includes(c._id.toString()),
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('[GET COMMUNITIES] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch communities' });
  }
};

// @desc    Get single community by slug
// @route   GET /api/communities/:slug
// @access  Public
exports.getCommunityBySlug = async (req, res) => {
  try {
    const community = await Community.findOne({ slug: req.params.slug })
      .populate('creatorId', 'fullName username profilePhoto clerkUserId');

    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    let isFollowing = false;
    if (req.user) {
      const follower = await CommunityFollower.findOne({
        communityId: community._id,
        userId: req.user._id,
      });
      isFollowing = !!follower;
    }

    return res.status(200).json({
      success: true,
      data: { ...community.toJSON(), isFollowing },
    });
  } catch (error) {
    console.error('[GET COMMUNITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch community' });
  }
};

// @desc    Create a community
// @route   POST /api/communities
// @access  Private
exports.createCommunity = async (req, res) => {
  try {
    const { name, description, avatar, banner } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Community name is required' });
    }

    const trimmedName = name.trim();
    const slug = slugify(trimmedName, { lower: true, strict: true });

    if (!slug) {
      return res.status(400).json({ success: false, message: 'Community name must produce a valid URL slug' });
    }

    let community;
    try {
      community = await Community.create({
        name: trimmedName,
        slug,
        description: description?.trim() || '',
        avatar: normalizeImagePayload(avatar, 'avatar'),
        banner: normalizeImagePayload(banner, 'banner'),
        creatorId: req.user._id,
        memberCount: 1,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'A community with this name already exists. Please choose a different name.',
        });
      }
      throw err;
    }

    // Creator automatically follows
    await CommunityFollower.create({
      communityId: community._id,
      userId: req.user._id,
    });

    const populated = await Community.findById(community._id)
      .populate('creatorId', 'fullName username profilePhoto clerkUserId');

    return res.status(201).json({
      success: true,
      data: { ...populated.toJSON(), isFollowing: true },
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error('[CREATE COMMUNITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create community' });
  }
};

// @desc    Update a community
// @route   PUT /api/communities/:id
// @access  Private (creator only)
exports.updateCommunity = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);

    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    if (community.creatorId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Only the community creator can edit it' });
    }

    const { name, description, avatar, banner } = req.body;

    if (name !== undefined) {
      const trimmedName = name.trim();
      community.name = trimmedName;
      community.slug = slugify(trimmedName, { lower: true, strict: true });
    }
    if (description !== undefined) community.description = description.trim();

    // Handle avatar replacement — delete old from Cloudinary before saving new
    if (avatar !== undefined) {
      const nextAvatar = normalizeImagePayload(avatar, 'avatar');
      if (community.avatar?.publicId && community.avatar.publicId !== nextAvatar.publicId) {
        await deleteImageFromCloudinary(community.avatar.publicId);
      }
      community.avatar = nextAvatar;
    }

    // Handle banner replacement — delete old from Cloudinary before saving new
    if (banner !== undefined) {
      const nextBanner = normalizeImagePayload(banner, 'banner');
      if (community.banner?.publicId && community.banner.publicId !== nextBanner.publicId) {
        await deleteImageFromCloudinary(community.banner.publicId);
      }
      community.banner = nextBanner;
    }

    try {
      await community.save();
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'A community with this name already exists. Please choose a different name.',
        });
      }
      throw err;
    }

    const populated = await Community.findById(community._id)
      .populate('creatorId', 'fullName username profilePhoto clerkUserId');

    return res.status(200).json({
      success: true,
      data: populated.toJSON(),
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error('[UPDATE COMMUNITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update community' });
  }
};

// @desc    Delete a community
// @route   DELETE /api/communities/:id
// @access  Private (creator only)
exports.deleteCommunity = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);

    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    if (community.creatorId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Only the community creator can delete it' });
    }

    if (community.avatar?.publicId) {
      await deleteImageFromCloudinary(community.avatar.publicId);
    }
    if (community.banner?.publicId) {
      await deleteImageFromCloudinary(community.banner.publicId);
    }

    // Remove all followers
    await CommunityFollower.deleteMany({ communityId: community._id });
    await Community.deleteOne({ _id: community._id });

    return res.status(200).json({
      success: true,
      message: 'Community deleted successfully',
    });
  } catch (error) {
    console.error('[DELETE COMMUNITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete community' });
  }
};

// @desc    Follow a community
// @route   POST /api/communities/:id/follow
// @access  Private
exports.followCommunity = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    try {
      await CommunityFollower.create({
        communityId: community._id,
        userId: req.user._id,
      });
      // Atomically increment member count
      await Community.updateOne({ _id: community._id }, { $inc: { memberCount: 1 } });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(400).json({ success: false, message: 'You already follow this community' });
      }
      throw err;
    }

    const updated = await Community.findById(community._id);
    return res.status(200).json({
      success: true,
      data: { memberCount: updated.memberCount, isFollowing: true },
    });
  } catch (error) {
    console.error('[FOLLOW COMMUNITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to follow community' });
  }
};

// @desc    Unfollow a community
// @route   POST /api/communities/:id/unfollow
// @access  Private
exports.unfollowCommunity = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    const result = await CommunityFollower.deleteOne({
      communityId: community._id,
      userId: req.user._id,
    });

    if (result.deletedCount === 0) {
      return res.status(400).json({ success: false, message: 'You are not following this community' });
    }

    // Atomically decrement member count (never below 0)
    await Community.updateOne(
      { _id: community._id, memberCount: { $gt: 0 } },
      { $inc: { memberCount: -1 } }
    );

    const updated = await Community.findById(community._id);
    return res.status(200).json({
      success: true,
      data: { memberCount: updated.memberCount, isFollowing: false },
    });
  } catch (error) {
    console.error('[UNFOLLOW COMMUNITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to unfollow community' });
  }
};

// @desc    Get personalized community activity feed for current user
// @route   GET /api/communities/me/activity
// @access  Private
exports.getMyCommunityActivity = async (req, res) => {
  try {
    const communitiesLimit = Math.min(Math.max(Number(req.query.communitiesLimit) || 6, 1), 20);
    const postsLimit = Math.min(Math.max(Number(req.query.postsLimit) || 4, 1), 20);
    const notificationsLimit = Math.min(Math.max(Number(req.query.notificationsLimit) || 4, 1), 20);

    const followedEntries = await CommunityFollower.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('communityId', 'name slug avatar memberCount')
      .limit(communitiesLimit);

    const joinedCommunities = followedEntries
      .map((entry) => entry.communityId)
      .filter(Boolean)
      .map((community) => ({
        ...community.toJSON(),
        isFollowing: true,
      }));

    const joinedCommunityIds = joinedCommunities.map((community) => community._id || community.id);

    let latestPosts = [];
    if (joinedCommunityIds.length > 0) {
      latestPosts = await Post.find({ communityId: { $in: joinedCommunityIds } })
        .sort({ createdAt: -1 })
        .limit(postsLimit)
        .populate('communityId', 'name slug')
        .populate('author', 'fullName username profilePhoto');
    }

    const interactionTypes = ['LIKE', 'REPLY', 'MENTION'];

    const [recentInteractions, unreadInteractions] = await Promise.all([
      Notification.find({
        recipientId: req.user._id,
        type: { $in: interactionTypes },
      })
        .sort({ lastActivityAt: -1, createdAt: -1 })
        .limit(notificationsLimit)
        .populate('senderId', 'fullName username profilePhoto')
        .populate('postId', 'content')
        .populate('communityId', 'name slug'),
      Notification.countDocuments({
        recipientId: req.user._id,
        read: false,
        type: { $in: interactionTypes },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        joinedCommunities,
        latestPosts,
        recentInteractions,
        unreadInteractions,
      },
    });
  } catch (error) {
    console.error('[MY COMMUNITY ACTIVITY] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load community activity' });
  }
};
