const Skill = require('../models/Skill');
const Enrollment = require('../models/Enrollment');
const SkillEnrollment = require('../models/SkillEnrollment');
const User = require('../models/User');

// Helper: Recalculate enrollment count for a skill
const recalculateEnrollmentCount = async (skillId) => {
  try {
    const count = await SkillEnrollment.countDocuments({ skillId });
    await Skill.findByIdAndUpdate(skillId, { enrollmentCount: count });
    return count;
  } catch (error) {
    console.error('Error recalculating enrollment count:', error);
    return 0;
  }
};

// @desc    Get all skills (trending courses)
// @route   GET /api/skills
// @access  Public
const getSkills = async (req, res) => {
  try {
    const { trending } = req.query;
    
    const query = trending === 'true' ? { trending: true } : {};
    let skills = await Skill.find(query).sort({ enrollmentCount: -1 });
    
    // Recalculate enrollment counts for accurate display
    skills = await Promise.all(skills.map(async (skill) => {
      const actualCount = await SkillEnrollment.countDocuments({ skillId: skill._id });
      skill.enrollmentCount = actualCount;
      return skill;
    }));
    
    res.status(200).json({ success: true, data: skills });
  } catch (error) {
    console.error('Error fetching skills:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch skills' });
  }
};

// @desc    Get skill by ID with roadmap
// @route   GET /api/skills/:id
// @access  Public
const getSkillById = async (req, res) => {
  try {
    const { id } = req.params;
    const skill = await Skill.findById(id);
    
    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }
    
    // Recalculate enrollment count for accurate display
    const actualCount = await SkillEnrollment.countDocuments({ skillId: id });
    skill.enrollmentCount = actualCount;
    
    res.status(200).json({ success: true, data: skill });
  } catch (error) {
    console.error('Error fetching skill:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch skill details' });
  }
};

// @desc    Enroll user in a skill
// @route   POST /api/skills/:id/enroll
// @access  Private
const enrollInSkill = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    
    // Check if skill exists
    const skill = await Skill.findById(id);
    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }
    
    // Check if already enrolled - return existing enrollment
    const existingEnrollment = await Enrollment.findOne({ userId, skillId: id }).populate('skillId');
    if (existingEnrollment) {
      return res.status(200).json({ 
        success: true,
        message: 'Already enrolled in this course',
        data: existingEnrollment 
      });
    }
    
    // Create enrollment
    const enrollment = await Enrollment.create({
      userId,
      skillId: id,
      currentLevel: 'beginner',
      completedTopics: [],
      progressPercentage: 0,
      status: 'active',
    });
    
    // Increment enrollment count
    skill.enrollmentCount += 1;
    await skill.save();
    
    // Populate skillId before returning
    await enrollment.populate('skillId');
    
    res.status(201).json({
      success: true,
      message: 'Successfully enrolled',
      data: enrollment,
    });
  } catch (error) {
    console.error('Error enrolling in skill:', error);
    res.status(500).json({ success: false, message: 'Failed to enroll in course' });
  }
};

// @desc    Update skill progress
// @route   POST /api/skills/:id/progress
// @access  Private
const updateProgress = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const { completedTopicId, completedTopicIds } = req.body;
    
    // Accept either single topic ID or array of topic IDs
    const topicsToComplete = completedTopicIds || (completedTopicId ? [completedTopicId] : []);
    
    if (!topicsToComplete.length) {
      return res.status(400).json({ 
        success: false, 
        message: 'completedTopicId or completedTopicIds is required' 
      });
    }
    
    // Find enrollment
    const enrollment = await Enrollment.findOne({ userId, skillId: id });
    if (!enrollment) {
      return res.status(404).json({ 
        success: false, 
        message: 'Enrollment not found. Please enroll first.' 
      });
    }
    
    // Get skill to calculate total topics
    const skill = await Skill.findById(id);
    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }
    
    // Add new completed topics (avoid duplicates)
    topicsToComplete.forEach(topicId => {
      if (!enrollment.completedTopics.includes(topicId)) {
        enrollment.completedTopics.push(topicId);
      }
    });
    
    // Calculate total topics across all levels
    const totalTopics = skill.roadmap.reduce((sum, level) => sum + level.topics.length, 0);
    
    // Update progress percentage
    enrollment.progressPercentage = Math.round(
      (enrollment.completedTopics.length / totalTopics) * 100
    );
    
    // Check if current level is complete and unlock next level
    const currentLevelData = skill.roadmap.find((l) => l.name === enrollment.currentLevel);
    if (currentLevelData) {
      const currentLevelTopicIds = currentLevelData.topics.map(t => t.id);
      const completedInCurrentLevel = enrollment.completedTopics.filter(
        topicId => currentLevelTopicIds.includes(topicId)
      ).length;
      
      if (completedInCurrentLevel >= currentLevelTopicIds.length) {
        // Unlock next level
        if (enrollment.currentLevel === 'beginner') {
          enrollment.currentLevel = 'intermediate';
        } else if (enrollment.currentLevel === 'intermediate') {
          enrollment.currentLevel = 'advanced';
        } else if (enrollment.currentLevel === 'advanced' && enrollment.progressPercentage === 100) {
          enrollment.status = 'completed';
        }
      }
    }
    
    enrollment.lastAccessedAt = new Date();
    await enrollment.save();
    await enrollment.populate('skillId');
    
    res.status(200).json({
      success: true,
      message: 'Progress updated successfully',
      data: enrollment,
    });
  } catch (error) {
    console.error('Error updating progress:', error);
    res.status(500).json({ success: false, message: 'Failed to update progress' });
  }
};

// @desc    Get user's enrollments
// @route   GET /api/users/:userId/enrollments
// @access  Private
const getUserEnrollments = async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Ensure user can only access their own enrollments
    if (req.user._id.toString() !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }
    
    const enrollments = await Enrollment.find({ userId })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });
    
    res.status(200).json({ success: true, data: enrollments });
  } catch (error) {
    console.error('Error fetching enrollments:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enrollments' });
  }
};

// @desc    Get current user's enrollments
// @route   GET /api/enrollments/me
// @access  Private
const getMyEnrollments = async (req, res) => {
  try {
    const userId = req.user._id;
    
    const enrollments = await Enrollment.find({ userId })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });
    
    res.status(200).json({ success: true, data: enrollments });
  } catch (error) {
    console.error('Error fetching enrollments:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enrollments' });
  }
};

// @desc    Get user's enrollment for specific skill
// @route   GET /api/skills/:id/enrollment
// @access  Private
const getSkillEnrollment = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    
    const enrollment = await Enrollment.findOne({ userId, skillId: id }).populate('skillId');
    
    if (!enrollment) {
      return res.status(404).json({ success: false, message: 'Not enrolled in this course' });
    }
    
    res.status(200).json({ success: true, data: enrollment });
  } catch (error) {
    console.error('Error fetching enrollment:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enrollment' });
  }
};

// @desc    Get skill progress for user (optional)
// @route   GET /api/skills/:id/progress
// @access  Private
const getSkillProgress = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.query.userId || req.user._id;
    
    // Only allow users to view their own progress unless admin
    if (req.user._id.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }
    
    const enrollment = await Enrollment.findOne({ userId, skillId: id }).populate('skillId');
    
    if (!enrollment) {
      return res.status(404).json({ success: false, message: 'Not enrolled in this course' });
    }
    
    res.status(200).json({ success: true, data: enrollment });
  } catch (error) {
    console.error('Error fetching progress:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch progress' });
  }
};

// @desc    Unenroll from skill with level-based logic
// @route   POST /api/skills/:id/unenroll
// @access  Private
const unenrollFromSkill = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    // Find enrollment
    const enrollment = await Enrollment.findOne({ userId, skillId: id }).populate('skillId');
    
    if (!enrollment) {
      return res.status(404).json({ success: false, message: 'Not enrolled in this course' });
    }

    // Delete the enrollment completely (remove all progress)
    await Enrollment.findByIdAndDelete(enrollment._id);
    
    // Delete any SkillEnrollment records for this user and skill
    const SkillEnrollment = require('../models/SkillEnrollment');
    await SkillEnrollment.deleteMany({ userId, skillId: id });
    
    // Decrement enrollment count
    await Skill.findByIdAndUpdate(id, {
      $inc: { enrollmentCount: -1 }
    });
    
    return res.status(200).json({
      success: true,
      message: 'Unenrolled successfully. All progress has been removed.',
      data: { skillId: id, deleted: true }
    });
  } catch (error) {
    console.error('Error unenrolling from skill:', error);
    res.status(500).json({ success: false, message: 'Failed to unenroll from course' });
  }
};

// ==================== NEW LEVEL-BASED ENROLLMENT SYSTEM ====================

// @desc    Enroll user in a specific level
// @route   POST /api/skills/:id/enroll-level
// @access  Private
const enrollInLevel = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const { level } = req.body;
    const userId = req.user._id;

    // Validate level
    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid level. Must be beginner, intermediate, or advanced' 
      });
    }

    // Check if skill exists
    const skill = await Skill.findById(skillId);
    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }

    // Get or create enrollment
    let enrollment = await SkillEnrollment.findOne({ userId, skillId });
    
    if (!enrollment) {
      // Create new enrollment
      enrollment = new SkillEnrollment({
        userId,
        skillId,
        levels: {
          beginner: { enrolled: false, completed: false },
          intermediate: { enrolled: false, completed: false },
          advanced: { enrolled: false, completed: false }
        },
        progress: {
          beginner: [],
          intermediate: [],
          advanced: []
        }
      });
    }

    // Check if level is unlocked
    if (!enrollment.isLevelUnlocked(level)) {
      return res.status(403).json({ 
        success: false, 
        message: 'This level is locked. Complete the previous level first.' 
      });
    }

    // Check if already enrolled
    if (enrollment.levels[level].enrolled) {
      return res.status(400).json({ 
        success: false, 
        message: 'Already enrolled in this level' 
      });
    }

    // Enroll in level
    enrollment.levels[level].enrolled = true;
    enrollment.levels[level].enrolledAt = new Date();
    enrollment.lastAccessedAt = new Date();

    // Initialize progress array for this level if empty
    if (enrollment.progress[level].length === 0) {
      const levelData = skill.roadmap.find(r => r.name === level);
      if (levelData && levelData.topics) {
        enrollment.progress[level] = levelData.topics.map(topic => ({
          topicId: topic.id,
          completed: false
        }));
      }
    }

    await enrollment.save();

    // Populate skill data
    await enrollment.populate('skillId');

    res.status(200).json({ 
      success: true, 
      data: enrollment,
      message: `Successfully enrolled in ${level} level` 
    });
  } catch (error) {
    console.error('Error enrolling in level:', error);
    res.status(500).json({ success: false, message: 'Failed to enroll in level' });
  }
};

// @desc    Complete a level
// @route   POST /api/skills/:id/complete-level
// @access  Private
const completeLevel = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const { level } = req.body;
    const userId = req.user._id;

    // Validate level
    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid level' 
      });
    }

    const enrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (!enrollment) {
      return res.status(404).json({ 
        success: false, 
        message: 'Enrollment not found' 
      });
    }

    // Check if enrolled in level
    if (!enrollment.levels[level].enrolled) {
      return res.status(400).json({ 
        success: false, 
        message: 'Not enrolled in this level' 
      });
    }

    // Check if already completed
    if (enrollment.levels[level].completed) {
      return res.status(400).json({ 
        success: false, 
        message: 'Level already completed' 
      });
    }

    // Verify all topics are completed
    const levelProgress = enrollment.progress[level];
    const allCompleted = levelProgress.every(topic => topic.completed);
    
    if (!allCompleted) {
      return res.status(400).json({ 
        success: false, 
        message: 'All topics must be completed before completing the level' 
      });
    }

    // Mark level as completed
    enrollment.levels[level].completed = true;
    enrollment.levels[level].completedAt = new Date();
    enrollment.lastAccessedAt = new Date();

    await enrollment.save();
    await enrollment.populate('skillId');

    res.status(200).json({ 
      success: true, 
      data: enrollment,
      message: `${level.charAt(0).toUpperCase() + level.slice(1)} level completed!` 
    });
  } catch (error) {
    console.error('Error completing level:', error);
    res.status(500).json({ success: false, message: 'Failed to complete level' });
  }
};

// @desc    Update topic progress
// @route   POST /api/skills/:id/update-progress
// @access  Private
const updateTopicProgress = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const { level, topicId, completed } = req.body;
    const userId = req.user._id;

    // Validate level
    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid level' 
      });
    }

    const enrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (!enrollment) {
      return res.status(404).json({ 
        success: false, 
        message: 'Enrollment not found' 
      });
    }

    // Check if enrolled in level
    if (!enrollment.levels[level].enrolled) {
      return res.status(400).json({ 
        success: false, 
        message: 'Not enrolled in this level' 
      });
    }

    // Find and update topic
    const topicIndex = enrollment.progress[level].findIndex(
      t => t.topicId === topicId
    );

    if (topicIndex === -1) {
      return res.status(404).json({ 
        success: false, 
        message: 'Topic not found in this level' 
      });
    }

    enrollment.progress[level][topicIndex].completed = completed;
    if (completed) {
      enrollment.progress[level][topicIndex].completedAt = new Date();
    } else {
      enrollment.progress[level][topicIndex].completedAt = undefined;
    }
    
    enrollment.lastAccessedAt = new Date();
    await enrollment.save();
    await enrollment.populate('skillId');

    res.status(200).json({ 
      success: true, 
      data: enrollment 
    });
  } catch (error) {
    console.error('Error updating progress:', error);
    res.status(500).json({ success: false, message: 'Failed to update progress' });
  }
};

// @desc    Get user's enrollment for a skill
// @route   GET /api/skills/:id/enrollment
// @access  Private
const getSkillEnrollmentStatus = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const userId = req.user._id;

    const enrollment = await SkillEnrollment.findOne({ userId, skillId })
      .populate('skillId');

    if (!enrollment) {
      return res.status(200).json({ 
        success: true, 
        data: null,
        message: 'Not enrolled in this skill' 
      });
    }

    res.status(200).json({ success: true, data: enrollment });
  } catch (error) {
    console.error('Error fetching enrollment:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enrollment' });
  }
};

// @desc    Get all user's enrollments
// @route   GET /api/skills/enrollments/my
// @access  Private
const getMySkillEnrollments = async (req, res) => {
  try {
    const userId = req.user._id;

    const enrollments = await SkillEnrollment.find({ userId })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });

    res.status(200).json({ success: true, data: enrollments });
  } catch (error) {
    console.error('Error fetching enrollments:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enrollments' });
  }
};

// @desc    Unenroll from a specific level (keep completed levels)
// @route   POST /api/skills/:id/unenroll-level
// @access  Private
const unenrollFromLevel = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const { level } = req.body;
    const userId = req.user._id;

    // Validate level
    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid level' 
      });
    }

    const enrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (!enrollment) {
      return res.status(404).json({ 
        success: false, 
        message: 'Enrollment not found' 
      });
    }

    // Check if enrolled in this level
    if (!enrollment.levels[level].enrolled) {
      return res.status(400).json({ 
        success: false, 
        message: 'Not enrolled in this level' 
      });
    }

    // Check if level is completed - don't allow unenrolling from completed levels
    if (enrollment.levels[level].completed) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot unenroll from a completed level' 
      });
    }

    // Unenroll from the level - reset enrollment but keep the structure
    enrollment.levels[level].enrolled = false;
    enrollment.levels[level].enrolledAt = null;
    
    // Clear progress for this level only (not completed levels)
    enrollment.progress[level] = [];
    
    enrollment.lastAccessedAt = new Date();

    await enrollment.save();
    await enrollment.populate('skillId');

    res.status(200).json({ 
      success: true, 
      data: enrollment,
      message: `Successfully unenrolled from ${level} level` 
    });
  } catch (error) {
    console.error('Error unenrolling from level:', error);
    res.status(500).json({ success: false, message: 'Failed to unenroll from level' });
  }
};

module.exports = {
  getSkills,
  getSkillById,
  enrollInSkill,
  updateProgress,
  getUserEnrollments,
  getMyEnrollments,
  getSkillEnrollment,
  getSkillProgress,
  unenrollFromSkill,
  // New level-based functions
  enrollInLevel,
  completeLevel,
  updateTopicProgress,
  getSkillEnrollmentStatus,
  getMySkillEnrollments,
  unenrollFromLevel,
};
