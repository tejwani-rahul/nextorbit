const mongoose = require('mongoose');
const UserFollow = require('../models/UserFollow');
const User = require('../models/User');
const Notification = require('../models/Notification');

/**
 * @desc    Toggle follow / unfollow a user
 * @route   POST /api/follow/:userId
 * @access  Private
 */
exports.toggleFollow = async (req, res) => {
  try {
    const { userId: targetClerkId } = req.params;
    const { id: currentClerkId } = req.clerkUser;

    // Resolve both users to MongoDB ObjectIds
    const [currentUser, targetUser] = await Promise.all([
      User.findOne({ clerkUserId: currentClerkId }).select('_id').lean(),
      User.findOne({ clerkUserId: targetClerkId }).select('_id').lean(),
    ]);

    if (!currentUser) {
      return res.status(404).json({ success: false, message: 'Current user not found.' });
    }
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    // Self-follow guard
    if (currentUser._id.toString() === targetUser._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot follow yourself.' });
    }

    const existing = await UserFollow.findOne({
      followerId: currentUser._id,
      followingId: targetUser._id,
    });

    let isFollowing;

    if (existing) {
      // Unfollow
      await UserFollow.deleteOne({ _id: existing._id });
      isFollowing = false;
    } else {
      // Follow
      await UserFollow.create({
        followerId: currentUser._id,
        followingId: targetUser._id,
      });
      isFollowing = true;

      // Fire FOLLOW notification
      Notification.create({
        recipientId: targetUser._id,
        senderId: currentUser._id,
        type: 'FOLLOW',
        message: 'started following you',
      }).catch(err => console.error('[NOTIFICATION] Follow error:', err));
    }

    // Return updated follower count
    const followerCount = await UserFollow.countDocuments({ followingId: targetUser._id });

    return res.status(200).json({
      success: true,
      data: { isFollowing, followerCount },
    });
  } catch (error) {
    // Handle race condition: duplicate key from concurrent follow
    if (error.code === 11000) {
      return res.status(200).json({
        success: true,
        data: { isFollowing: true },
        message: 'Already following.',
      });
    }
    console.error('[TOGGLE FOLLOW] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to toggle follow.' });
  }
};

/**
 * @desc    Get follow status between current user and target user
 * @route   GET /api/follow/:userId/status
 * @access  Private
 */
exports.getFollowStatus = async (req, res) => {
  try {
    const { userId: targetClerkId } = req.params;
    const { id: currentClerkId } = req.clerkUser;

    const [currentUser, targetUser] = await Promise.all([
      User.findOne({ clerkUserId: currentClerkId }).select('_id').lean(),
      User.findOne({ clerkUserId: targetClerkId }).select('_id').lean(),
    ]);

    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const [isFollowingDoc, followerCount, followingCount] = await Promise.all([
      currentUser
        ? UserFollow.findOne({ followerId: currentUser._id, followingId: targetUser._id }).lean()
        : null,
      UserFollow.countDocuments({ followingId: targetUser._id }),
      UserFollow.countDocuments({ followerId: targetUser._id }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        isFollowing: !!isFollowingDoc,
        followerCount,
        followingCount,
      },
    });
  } catch (error) {
    console.error('[GET FOLLOW STATUS] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to get follow status.' });
  }
};

/**
 * @desc    Get followers or following list for a user
 * @route   GET /api/follow/:userId/list?type=followers|following&page=1&limit=20
 * @access  Private
 */
exports.getFollowList = async (req, res) => {
  try {
    const { userId: targetClerkId } = req.params;
    const { type = 'followers', page = 1, limit = 20 } = req.query;

    const targetUser = await User.findOne({ clerkUserId: targetClerkId }).select('_id').lean();
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    let query;
    let populateField;

    if (type === 'following') {
      query = { followerId: targetUser._id };
      populateField = 'followingId';
    } else {
      query = { followingId: targetUser._id };
      populateField = 'followerId';
    }

    const [docs, total] = await Promise.all([
      UserFollow.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate(populateField, 'clerkUserId username fullName profilePhoto bio')
        .lean(),
      UserFollow.countDocuments(query),
    ]);

    const users = docs
      .map((doc) => doc[populateField])
      .filter(Boolean);

    return res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page: pageNum,
        pages: Math.ceil(total / limitNum) || 1,
        total,
      },
    });
  } catch (error) {
    console.error('[GET FOLLOW LIST] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to get follow list.' });
  }
};
