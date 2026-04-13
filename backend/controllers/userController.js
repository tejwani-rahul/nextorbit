const SkillEnrollment = require('../models/SkillEnrollment');
const User = require('../models/User');
const { deleteImageFromCloudinary } = require('../utils/cloudinary');

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeUsername = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

const parseProfileBannerPayload = (value) => {
  if (value === null) {
    return { url: '', publicId: '' };
  }

  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Profile banner must be null or an object with non-empty url and publicId.');
  }

  const url = typeof value.url === 'string' ? value.url.trim() : '';
  const publicId = typeof value.publicId === 'string' ? value.publicId.trim() : '';

  if (!url || !publicId) {
    throw new Error('Profile banner must include non-empty url and publicId strings.');
  }

  return { url, publicId };
};

const ensureUsernameAvailable = async (username, excludeUserId) => {
  const existing = await User.findOne({ username, _id: { $ne: excludeUserId } });
  return !existing;
};

/**
 * User Controller for Clerk-Authenticated Users
 * 
 * Note: All auth operations (password, email, profile) are handled by Clerk.
 * This controller manages only app-specific data.
 */

// @desc    Update username
// @route   PUT /api/user/username
// @access  Private
exports.updateUsername = async (req, res) => {
  try {
    const { username } = req.body;
    const { id: clerkUserId } = req.clerkUser;

    if (!username || typeof username !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Username is required.',
      });
    }

    const sanitized = normalizeUsername(username);

    // Validate format
    if (!USERNAME_PATTERN.test(sanitized)) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3-30 characters and contain only lowercase letters, numbers, and underscores.',
      });
    }

    const user = await User.findOne({ clerkUserId });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    // Check if username is already taken by another user
    const usernameAvailable = await ensureUsernameAvailable(sanitized, user._id);
    if (!usernameAvailable) {
      return res.status(409).json({
        success: false,
        message: 'This username is already taken. Please choose a different one.',
      });
    }

    user.username = sanitized;
    await user.save();

    return res.status(200).json({
      success: true,
      data: { user: user.toJSON() },
      message: 'Username updated successfully.',
    });
  } catch (error) {
    // Handle race condition: E11000 duplicate key
    if (error.code === 11000 && error.keyPattern?.username) {
      return res.status(409).json({
        success: false,
        message: 'This username is already taken. Please choose a different one.',
      });
    }
    console.error('[UPDATE USERNAME] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update username.',
    });
  }
};

// @desc    Update user profile details from centralized settings page
// @route   PUT /api/user/profile
// @access  Private
exports.updateUserProfileDetails = async (req, res) => {
  try {
    const { id: clerkUserId } = req.clerkUser;
    const { fullName, username, bio, profilePhoto, profileBanner, email } = req.body;

    const hasFullName = fullName !== undefined;
    const hasUsername = username !== undefined;
    const hasBio = bio !== undefined;
    const hasProfilePhoto = profilePhoto !== undefined;
    const hasProfileBanner = profileBanner !== undefined;
    const hasEmail = email !== undefined;

    if (!hasFullName && !hasUsername && !hasBio && !hasProfilePhoto && !hasProfileBanner && !hasEmail) {
      return res.status(400).json({
        success: false,
        message: 'At least one field is required: fullName, username, bio, profilePhoto, profileBanner, or email.',
      });
    }

    const user = await User.findOne({ clerkUserId });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    if (hasFullName) {
      if (typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Full name cannot be empty.',
        });
      }
      user.fullName = fullName.trim();
    }

    if (hasUsername) {
      const normalizedUsername = normalizeUsername(username);
      if (!USERNAME_PATTERN.test(normalizedUsername)) {
        return res.status(400).json({
          success: false,
          message: 'Username must be 3-30 characters and contain only lowercase letters, numbers, and underscores.',
        });
      }

      const usernameAvailable = await ensureUsernameAvailable(normalizedUsername, user._id);
      if (!usernameAvailable) {
        return res.status(409).json({
          success: false,
          message: 'This username is already taken. Please choose a different one.',
        });
      }

      user.username = normalizedUsername;
    }

    if (hasBio) {
      if (typeof bio !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Bio must be a string.',
        });
      }

      const trimmedBio = bio.trim();
      if (trimmedBio.length > 160) {
        return res.status(400).json({
          success: false,
          message: 'Bio must be 160 characters or less.',
        });
      }

      user.bio = trimmedBio;
    }

    if (hasProfilePhoto) {
      if (typeof profilePhoto !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Profile photo must be a string URL.',
        });
      }
      user.profilePhoto = profilePhoto;
    }

    if (hasProfileBanner) {
      let nextBanner;
      try {
        nextBanner = parseProfileBannerPayload(profileBanner);
      } catch (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError.message,
        });
      }

      const previousPublicId = user.profileBanner?.publicId;
      if (previousPublicId && previousPublicId !== nextBanner.publicId) {
        await deleteImageFromCloudinary(previousPublicId);
      }

      user.profileBanner = nextBanner;
    }

    if (hasEmail) {
      if (typeof email !== 'string' || !email.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Email cannot be empty.',
        });
      }

      const trimmedEmail = email.trim();
      if (!EMAIL_PATTERN.test(trimmedEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Valid email is required.',
        });
      }

      user.email = trimmedEmail;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      data: { user: user.toJSON() },
      message: 'Profile updated successfully.',
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.username) {
      return res.status(409).json({
        success: false,
        message: 'This username is already taken. Please choose a different one.',
      });
    }

    console.error('[UPDATE PROFILE DETAILS] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update profile.',
    });
  }
};


// @desc    Update user preferences
// @route   PUT /api/user/preferences
// @access  Private
exports.updateUserPreferences = async (req, res) => {
  try {
    const { preferences } = req.body;
    const { id: clerkUserId } = req.clerkUser;
    
    const user = await User.findOne({ clerkUserId });
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found. Please sync your account first.',
      });
    }

    // Deep-merge preferences (handles nested notifications object)
    if (preferences) {
      const current = user.preferences?.toObject?.() || user.preferences || {};

      // Ensure user.preferences exists and is in sync with current snapshot
      user.preferences = current;

      if (preferences.notifications !== undefined) {
        // Handle new object-shaped notifications payload
        if (preferences.notifications && typeof preferences.notifications === 'object' && !Array.isArray(preferences.notifications)) {
          const currentNotifs = (typeof current.notifications === 'object' && current.notifications !== null)
            ? current.notifications
            : { enabled: true, reply: true, like: true, mention: true, modAction: true };

          user.preferences.notifications = { ...currentNotifs, ...preferences.notifications };
        // Handle legacy boolean notifications payload (e.g., { notifications: false })
        } else if (typeof preferences.notifications === 'boolean') {
          const currentNotifs = (typeof current.notifications === 'object' && current.notifications !== null)
            ? current.notifications
            : { enabled: true, reply: true, like: true, mention: true, modAction: true };

          user.preferences.notifications = { ...currentNotifs, enabled: preferences.notifications };
        }
      }

      if (preferences.emailUpdates !== undefined) {
        user.preferences.emailUpdates = preferences.emailUpdates;
      }

      if (preferences.theme !== undefined) {
        user.preferences.theme = preferences.theme;
      }

      await user.save();
    }

    return res.status(200).json({
      success: true,
      data: {
        user: user.toJSON(),
      },
    });
  } catch (error) {
    console.error('[UPDATE PREFERENCES] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update preferences',
    });
  }
};

// @desc    Get user's skill learning progress
// @route   GET /api/user/progress/:clerkUserId
// @access  Private
exports.getUserSkillProgress = async (req, res) => {
  try {
    const { clerkUserId } = req.params;
    const { id: authClerkUserId } = req.clerkUser;
    
    // Ensure user can only access their own progress
    if (authClerkUserId !== clerkUserId) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }
    
    // Find MongoDB user
    const user = await User.findOne({ clerkUserId });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Fetch all enrollments with skill details
    const enrollments = await SkillEnrollment.find({ userId: user._id })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });
    
    // Format progress data
    const progressData = enrollments.map(enrollment => {
      const skill = enrollment.skillId;
      const levels = Array.isArray(skill?.levels) ? skill.levels : [];

      const getLevelTopicIds = (levelName) => {
        const levelData = levels.find((lvl) => (lvl.level || lvl.name) === levelName);
        if (!levelData) return [];

        const directTopicIds = (levelData.topics || [])
          .map((topic) => topic?.id || topic?._id?.toString())
          .filter(Boolean);

        const moduleTopicIds = (levelData.modules || []).flatMap((moduleItem) =>
          (moduleItem.topics || [])
            .map((topic) => topic?.id || topic?._id?.toString())
            .filter(Boolean)
        );

        return [...new Set([...moduleTopicIds, ...directTopicIds])];
      };

      const beginnerTopicIds = getLevelTopicIds('beginner');
      const intermediateTopicIds = getLevelTopicIds('intermediate');
      const advancedTopicIds = getLevelTopicIds('advanced');
      const totalTopics = beginnerTopicIds.length + intermediateTopicIds.length + advancedTopicIds.length;
      
      const completedBeginnerCount = (enrollment.progress?.beginner || []).filter(t => t.completed).length;
      const completedIntermediateCount = (enrollment.progress?.intermediate || []).filter(t => t.completed).length;
      const completedAdvancedCount = (enrollment.progress?.advanced || []).filter(t => t.completed).length;

      const completedTopics = completedBeginnerCount + completedIntermediateCount + completedAdvancedCount;
      
      return {
        _id: enrollment._id,
        skill: {
          _id: skill._id,
          name: skill.name,
          slug: skill.slug,
          image: skill.image,
          icon: skill.icon,
          category: skill.category,
        },
        currentLevel: enrollment.currentLevel,
        progressPercentage: enrollment.overallProgress || 0,
        status: enrollment.overallProgress === 100 ? 'completed' : 'active',
        completedTopics,
        totalTopics,
        levelProgress: {
          beginner: {
            completed: completedBeginnerCount,
            total: beginnerTopicIds.length,
            percentage: beginnerTopicIds.length > 0 ? Math.round((completedBeginnerCount / beginnerTopicIds.length) * 100) : 0
          },
          intermediate: {
            completed: completedIntermediateCount,
            total: intermediateTopicIds.length,
            percentage: intermediateTopicIds.length > 0 ? Math.round((completedIntermediateCount / intermediateTopicIds.length) * 100) : 0
          },
          advanced: {
            completed: completedAdvancedCount,
            total: advancedTopicIds.length,
            percentage: advancedTopicIds.length > 0 ? Math.round((completedAdvancedCount / advancedTopicIds.length) * 100) : 0
          }
        },
        enrolledAt: enrollment.createdAt,
        lastAccessedAt: enrollment.lastAccessedAt,
      };
    });
    
    res.status(200).json({ 
      success: true, 
      data: progressData 
    });
  } catch (error) {
    console.error('[GET PROGRESS] Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch skill progress' });
  }
};

// @desc    Get user's learning progress (NEW SYSTEM - SkillEnrollment model)
// @route   GET /api/user/learning-progress/:clerkUserId
// @access  Private
// NOTE: Returns FLATTENED array where each ENROLLED LEVEL is a separate item
exports.getUserLearningProgress = async (req, res) => {
  try {
    const { clerkUserId } = req.params;
    const { id: authClerkUserId } = req.clerkUser;
    
    // Ensure user can only access their own progress
    if (authClerkUserId !== clerkUserId) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }

    // authMiddleware already resolves and attaches Mongo user
    const userId = req.user?._id;
    if (!userId) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Keep query payload lean: only fields required by this response shape.
    const enrollments = await SkillEnrollment.find({ userId })
      .select('skillId levels progress lastAccessedAt createdAt')
      .populate({
        path: 'skillId',
        select: 'name slug image icon category',
        options: { lean: true }
      })
      .lean();

    // FLATTEN: Each enrolled level becomes a separate "sub-course" item
    const subCourses = [];
    const specializations = [];

    for (const enrollment of enrollments) {
      const skill = enrollment.skillId;
      if (!skill || !enrollment.levels || !enrollment.progress) continue;

      // Track enrollment status for specialization calculation
      let enrolledLevelCount = 0;
      let completedLevelCount = 0;

      // Process each level (beginner, intermediate, advanced)
      ['beginner', 'intermediate', 'advanced'].forEach((levelName) => {
        const levelData = enrollment.levels[levelName];

        // Only include enrolled levels
        if (!levelData?.enrolled) return;

        enrolledLevelCount += 1;

        // Calculate progress for this level
        const topics = Array.isArray(enrollment.progress[levelName])
          ? enrollment.progress[levelName]
          : [];

        let completed = 0;
        for (const topic of topics) {
          if (topic?.completed) completed += 1;
        }

        const progressPercentage = topics.length > 0
          ? Math.round((completed / topics.length) * 100) 
          : 0;

        // Determine status for this level
        // IMPORTANT: If enrolled, it's always at least "in-progress" (even if 0% complete)
        let status = 'not-started';
        if (levelData.completed || progressPercentage === 100) {
          status = 'completed';
          completedLevelCount += 1;
        } else if (levelData.enrolled) {
          // If enrolled but not completed, it's in-progress (even at 0%)
          status = 'in-progress';
        }

        // Create sub-course name (e.g., "Python - Beginner")
        const subCourseName = `${skill.name} - ${levelName.charAt(0).toUpperCase() + levelName.slice(1)}`;

        // Create sub-course item (treated as separate course)
        subCourses.push({
          _id: `${enrollment._id}_${levelName}`, // Unique ID for sub-course
          enrollmentId: enrollment._id, // Original enrollment ID
          skillId: skill._id, // Parent skill ID for grouping
          skillName: skill.name, // Parent skill name
          courseName: subCourseName, // Full sub-course name
          skill: {
            _id: skill._id,
            name: skill.name,
            slug: skill.slug,
            image: skill.image,
            icon: skill.icon,
            category: skill.category,
          },
          level: levelName, // 'beginner', 'intermediate', or 'advanced'
          levelDisplayName: levelName.charAt(0).toUpperCase() + levelName.slice(1), // 'Beginner', 'Intermediate', 'Advanced'
          enrolled: levelData.enrolled,
          completed: levelData.completed,
          enrolledAt: levelData.enrolledAt,
          completedAt: levelData.completedAt,
          progress: topics, // Topic completion array for this level
          progressPercentage,
          status,
          completedTopics: completed,
          totalTopics: topics.length,
          lastAccessedAt: enrollment.lastAccessedAt,
          createdAt: enrollment.createdAt,
          isSubCourse: true, // Flag to identify sub-courses
          specializationId: skill._id, // Link to potential specialization
        });
      });

      // Check if all three levels are completed - create specialization
      if (enrolledLevelCount === 3 && completedLevelCount === 3) {
        // All sub-courses completed - create specialization entry
        const allTopics = [
          ...(Array.isArray(enrollment.progress.beginner) ? enrollment.progress.beginner : []),
          ...(Array.isArray(enrollment.progress.intermediate) ? enrollment.progress.intermediate : []),
          ...(Array.isArray(enrollment.progress.advanced) ? enrollment.progress.advanced : []),
        ];

        let allCompletedTopics = 0;
        for (const topic of allTopics) {
          if (topic?.completed) allCompletedTopics += 1;
        }

        // Find the last completed date among all levels
        const completedDates = [
          enrollment.levels.beginner?.completedAt,
          enrollment.levels.intermediate?.completedAt,
          enrollment.levels.advanced?.completedAt,
        ].filter(Boolean);

        const specializationCompletedAt = completedDates.length > 0
          ? new Date(Math.max(...completedDates.map((date) => new Date(date).getTime())))
          : null;

        specializations.push({
          _id: `${enrollment._id}_specialization`,
          enrollmentId: enrollment._id,
          skillId: skill._id,
          skillName: skill.name,
          courseName: `${skill.name} Specialization`, // Specialization name
          skill: {
            _id: skill._id,
            name: skill.name,
            slug: skill.slug,
            image: skill.image,
            icon: skill.icon,
            category: skill.category,
          },
          type: 'specialization',
          completed: true,
          completedAt: specializationCompletedAt,
          progressPercentage: 100,
          status: 'completed',
          completedTopics: allCompletedTopics,
          totalTopics: allTopics.length,
          subCourses: ['beginner', 'intermediate', 'advanced'], // Sub-courses included
          lastAccessedAt: enrollment.lastAccessedAt,
          createdAt: enrollment.createdAt,
          isSpecialization: true, // Flag to identify specializations
        });
      }
    }

    // Combine sub-courses and specializations
    const allCourses = [...subCourses, ...specializations];

    // Sort by last accessed/completed (most recent first)
    allCourses.sort((a, b) => {
      const dateA = new Date(a.completedAt || a.lastAccessedAt || a.createdAt || 0).getTime();
      const dateB = new Date(b.completedAt || b.lastAccessedAt || b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    res.status(200).json({
      success: true, 
      data: allCourses, // Array of sub-courses and specializations
      summary: {
        totalSubCourses: subCourses.length,
        completedSubCourses: subCourses.filter((course) => course.completed).length,
        inProgressSubCourses: subCourses.filter((course) => course.status === 'in-progress').length,
        specializations: specializations.length,
      }
    });
  } catch (error) {
    console.error('[GET LEARNING PROGRESS] Error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch learning progress' });
  }
};

// @desc    Delete user account (from MongoDB only - Clerk deletion happens in frontend)
// @route   DELETE /api/user/delete
// @access  Private
exports.deleteUserAccount = async (req, res) => {
  try {
    const { id: clerkUserId } = req.clerkUser;
    
    // Find the user
    const user = await User.findOne({ clerkUserId });
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Delete all user-related enrollments from MongoDB
    await SkillEnrollment.deleteMany({ userId: user._id });
    
    // Delete the user from MongoDB
    await User.deleteOne({ clerkUserId });

    // Delete user from Clerk using Clerk Backend API
    try {
      const clerkResponse = await fetch(`https://api.clerk.com/v1/users/${clerkUserId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${process.env.CLERK_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (!clerkResponse.ok) {
        const errorText = await clerkResponse.text();
        console.error('[DELETE USER] Clerk deletion failed:', errorText);
        // Don't fail the entire request - MongoDB data is already deleted
      }
    } catch (clerkError) {
      console.error('[DELETE USER] Clerk API error:', clerkError);
      // Continue - MongoDB deletion succeeded
    }

    return res.status(200).json({
      success: true,
      message: 'Account deleted successfully',
    });
  } catch (error) {
    console.error('[DELETE USER] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete account',
    });
  }
};

exports.getUserProfile = async (req, res) => {
  try {
    const { idOrUsername } = req.params;
    let user = await User.findOne({ clerkUserId: idOrUsername });
    if (!user) {
      user = await User.findOne({ username: idOrUsername });
    }
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const Post = require('../models/Post');
    const Comment = require('../models/Comment');
    const Community = require('../models/Community');
    const CommunityFollower = require('../models/CommunityFollower');
    const UserFollow = require('../models/UserFollow');

    // Resolve viewer for follow status (may be unauthenticated)
    let viewerMongoId = null;
    if (req.auth?.userId) {
      const viewer = await User.findOne({ clerkUserId: req.auth.userId }).select('_id').lean();
      if (viewer) viewerMongoId = viewer._id;
    }

    /**
     * OPTIMIZED: Parallel aggregations to get all metrics efficiently
     * Using Promise.all to execute queries in parallel
     */
    const [postMetrics, commentMetrics, communityMetrics, followerCount, followingCount, viewerFollowDoc, viewerIsFollowedByDoc] = await Promise.all([
      // Count posts and sum upvotes from posts
      Post.aggregate([
        { $match: { author: user._id } },
        {
          $facet: {
            count: [{ $count: 'total' }],
            votes: [
              { $project: { 
                  score: { 
                    $subtract: [
                      { $size: { $ifNull: ['$upvotes', []] } },
                      { $size: { $ifNull: ['$downvotes', []] } }
                    ]
                  } 
              } },
              { $group: { _id: null, total: { $sum: '$score' } } }
            ]
          }
        }
      ]),
      // Count comments and sum upvotes from comments
      Comment.aggregate([
        { $match: { author: user._id } },
        {
          $facet: {
            count: [{ $count: 'total' }],
            votes: [
              { $project: { 
                  score: { 
                    $subtract: [
                      { $size: { $ifNull: ['$upvotes', []] } },
                      { $size: { $ifNull: ['$downvotes', []] } }
                    ]
                  } 
              } },
              { $group: { _id: null, total: { $sum: '$score' } } }
            ]
          }
        }
      ]),
      // Get followed communities (not just by post activity)
      CommunityFollower.aggregate([
        { $match: { userId: user._id } },
        { $limit: 100 },
        {
          $lookup: {
            from: 'communities',
            localField: 'communityId',
            foreignField: '_id',
            as: 'communityData'
          }
        },
        { $unwind: '$communityData' },
        {
          $lookup: {
            from: 'posts',
            let: { commId: '$communityId', authorId: user._id },
            pipeline: [
              { $match: { $expr: { $and: [{ $eq: ['$communityId', '$$commId'] }, { $eq: ['$author', '$$authorId'] }] } } },
              { $count: 'postCount' }
            ],
            as: 'postStats'
          }
        },
        {
          $project: {
            _id: '$communityId',
            name: '$communityData.name',
            avatar: '$communityData.avatar',
            slug: '$communityData.slug',
            postCount: { $ifNull: [{ $arrayElemAt: ['$postStats.postCount', 0] }, 0] }
          }
        },
        { $sort: { postCount: -1 } }
      ]),
      // Follow stats
      UserFollow.countDocuments({ followingId: user._id }),
      UserFollow.countDocuments({ followerId: user._id }),
      viewerMongoId
        ? UserFollow.findOne({ followerId: viewerMongoId, followingId: user._id }).lean()
        : null,
      viewerMongoId
        ? UserFollow.findOne({ followerId: user._id, followingId: viewerMongoId }).lean()
        : null,
    ]);

    // Extract metrics from results
    const totalPosts = postMetrics[0].count[0]?.total || 0;
    const postsScore = postMetrics[0].votes[0]?.total || 0;

    const totalComments = commentMetrics[0].count[0]?.total || 0;
    const commentsScore = commentMetrics[0].votes[0]?.total || 0;

    // Minimum vote score of 0
    const totalVotesReceived = Math.max(0, postsScore + commentsScore);
    const topCommunities = communityMetrics || [];

    // Return user profile with contribution metrics
    res.status(200).json({
      success: true,
      data: {
        ...user.toJSON(),
        contributionMetrics: {
          totalPosts,
          totalComments,
          totalVotesReceived
        },
        topCommunities: topCommunities.map(c => ({
          _id: c._id,
          name: c.name,
          avatar: c.avatar?.url || '',
          slug: c.slug,
          postCount: c.postCount
        })),
        followStats: {
          followerCount,
          followingCount,
          isFollowing: !!viewerFollowDoc,
          isFollowingViewer: !!viewerIsFollowedByDoc,
        },
      }
    });
  } catch (error) {
    console.error('[GET USER PROFILE] Error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

