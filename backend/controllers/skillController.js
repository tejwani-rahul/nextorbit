const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const User = require('../models/User');

/**
 * Unified Skill Controller
 *
 * Combines legacy skill CRUD + level-based enrollment
 * with the new LLM-powered skill learning module.
 * Single source of truth for all /api/skills routes.
 */

// ─── Services ────────────────────────────────────────
const { analyzeSkill, saveGeneratedSkill, enrollUserInSkill, expandTopicContent } = require('../services/skillLearningService');
const { semanticSkillSearch } = require('../services/skillSemanticSearchService');
const { enrichSkillWithResources, getTopicWithResources } = require('../services/skillResourceService');
const { processSkillChatMessage, getSkillOverview, explainTopic, getChatSessionSummary } = require('../services/skillChatService');
const { skillAnalysisRequestSchema, skillEnrollmentRequestSchema } = require('../schemas/skillLearningSchema');
const { ensureSkillCompletionCertificate } = require('../services/certificateService');
const { callLLMWithFallback, parseJSONResponse } = require('../services/roadmapLLMService');

// ═══════════════════════════════════════════════════════
//  LEGACY — Basic Skill CRUD
// ═══════════════════════════════════════════════════════

/** GET /api/skills */
const getSkills = async (req, res) => {
  try {
    const { trending } = req.query;

    const isTrending = trending === 'true';
    const filter = isTrending ? { status: 'active', trending: true } : { status: 'active' };

    // Basic pagination support – defaults keep existing behaviour but limit
    // trending results to 20 per page as requested.
    const page = Math.max(parseInt(req.query.page || '1', 10), 1);
    const limit = Math.max(
      parseInt(req.query.limit || (isTrending ? '20' : '50'), 10),
      1
    );
    const skip = (page - 1) * limit;

    const [skills, total] = await Promise.all([
      Skill.find(filter)
        .select('name description category icon slug difficulty enrollmentCount trending status isLLMGenerated generationMetadata enrichmentStatus features roadmap levels')
        .sort(isTrending ? { trending: -1, enrollmentCount: -1 } : { name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Skill.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: skills,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (error) {
    console.error('❌ [Skill] getSkills failed:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch skills. Please try again.' });
  }
};

/** GET /api/skills/:id */
const getSkillById = async (req, res) => {
  try {
    const skill = await Skill.findById(req.params.id).lean();
    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });
    res.json({ success: true, data: skill });
  } catch (error) {
    console.error('❌ [Skill] getSkillById failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ═══════════════════════════════════════════════════════
//  LEGACY — Enrollment (flat model)
// ═══════════════════════════════════════════════════════

/** POST /api/skills/:id/enroll */
const enrollInSkill = async (req, res) => {
  try {
    const skillId = req.params.id;
    const userId = req.user._id;

    const skill = await Skill.findById(skillId);
    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });

    let enrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (enrollment) return res.json({ success: true, enrollment, message: 'Already enrolled' });

    // Build beginner topic progress from roadmap / levels
    const beginnerLevel = skill.roadmap?.find(r => r.name === 'beginner') || skill.levels?.find(l => l.level === 'beginner');
    const topics = beginnerLevel?.topics || [];

    enrollment = await SkillEnrollment.create({
      userId,
      skillId,
      levels: { beginner: { enrolled: true, enrolledAt: new Date() } },
      progress: {
        beginner: topics.map(t => ({ topicId: t.id || t._id?.toString(), completed: false }))
      }
    });

    skill.enrollmentCount = (skill.enrollmentCount || 0) + 1;
    await skill.save();

    res.status(201).json({ success: true, enrollment, message: 'Enrolled successfully' });
  } catch (error) {
    console.error('❌ [Skill] enrollInSkill failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/unenroll */
const unenrollFromSkill = async (req, res) => {
  try {
    const enrollment = await SkillEnrollment.findOneAndDelete({
      userId: req.user._id,
      skillId: req.params.id
    });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    await Skill.findByIdAndUpdate(req.params.id, { $inc: { enrollmentCount: -1 } });
    res.json({ success: true, message: 'Unenrolled successfully' });
  } catch (error) {
    console.error('❌ [Skill] unenrollFromSkill failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/progress */
const updateProgress = async (req, res) => {
  try {
    const { level, topicTitle, action } = req.body;
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    const topic = (enrollment.progress[level] || []).find(t => t.topicId === topicTitle);
    if (topic) {
      topic.completed = action === 'complete';
      if (topic.completed) topic.completedAt = new Date();
    }
    await enrollment.save();

    res.json({ success: true, enrollment });
  } catch (error) {
    console.error('❌ [Skill] updateProgress failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:id/enrollment */
const getSkillEnrollment = async (req, res) => {
  try {
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    }).populate('skillId');
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    res.json({ success: true, data: enrollment });
  } catch (error) {
    console.error('❌ [Skill] getSkillEnrollment failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:id/progress */
const getSkillProgress = async (req, res) => {
  try {
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    res.json({
      success: true,
      data: {
        levels: enrollment.levels,
        progress: enrollment.progress,
        overallProgress: enrollment.overallProgress
      }
    });
  } catch (error) {
    console.error('❌ [Skill] getSkillProgress failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ═══════════════════════════════════════════════════════
//  LEVEL-BASED ENROLLMENT
// ═══════════════════════════════════════════════════════

/** POST /api/skills/:id/enroll-level */
const enrollInLevel = async (req, res) => {
  try {
    const { level } = req.body;
    const skillId = req.params.id;
    const userId = req.user._id;

    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level' });
    }

    const skill = await Skill.findById(skillId);
    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });

    let enrollment = await SkillEnrollment.findOne({ userId, skillId });

    if (!enrollment) {
      enrollment = new SkillEnrollment({ userId, skillId });
    }

    // Check unlock
    if (!enrollment.isLevelUnlocked(level)) {
      return res.status(400).json({ success: false, message: 'Complete the previous level first' });
    }
    if (enrollment.levels[level]?.enrolled) {
      return res.json({ success: true, data: enrollment, message: 'Already enrolled in this level' });
    }

    enrollment.levels[level] = { enrolled: true, enrolledAt: new Date(), completed: false };

    // Build progress array from roadmap / levels
    const levelData = skill.roadmap?.find(r => r.name === level) || skill.levels?.find(l => l.level === level);
    const topics = levelData?.topics || [];
    enrollment.progress[level] = topics.map(t => ({
      topicId: t.id || t._id?.toString(),
      completed: false
    }));

    if (level === 'beginner') {
      skill.enrollmentCount = (skill.enrollmentCount || 0) + 1;
      await skill.save();
    }
    await enrollment.save();
    await enrollment.populate('skillId');

    res.status(201).json({ success: true, data: enrollment, message: `Enrolled in ${level} level` });
  } catch (error) {
    console.error('❌ [Skill] enrollInLevel failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/complete-level */
const completeLevel = async (req, res) => {
  try {
    const { level } = req.body;
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    if (!enrollment.levels[level]?.enrolled) {
      return res.status(400).json({ success: false, message: 'Not enrolled in this level' });
    }

    const allDone = (enrollment.progress[level] || []).every(t => t.completed);
    if (!allDone) {
      return res.status(400).json({ success: false, message: 'Complete all topics first' });
    }

    enrollment.levels[level].completed = true;
    enrollment.levels[level].completedAt = new Date();
    enrollment.lastAccessedAt = new Date();
    enrollment.recalculateMasteryScore();
    await enrollment.save();
    await enrollment.populate('skillId');

    const certificate = await ensureSkillCompletionCertificate(req.user._id, req.params.id);

    res.json({
      success: true,
      data: enrollment,
      certificate,
      message: `${level} level completed! 🎉`
    });
  } catch (error) {
    console.error('❌ [Skill] completeLevel failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/update-progress */
const updateTopicProgress = async (req, res) => {
  try {
    const { level, topicId, completed } = req.body;
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    const topic = (enrollment.progress[level] || []).find(t => t.topicId === topicId);
    if (topic) {
      topic.completed = completed;
      if (completed) topic.completedAt = new Date();
    } else {
      if (!enrollment.progress[level]) enrollment.progress[level] = [];
      enrollment.progress[level].push({ topicId, completed, completedAt: completed ? new Date() : null });
    }

    enrollment.lastAccessedAt = new Date();
    enrollment.recalculateMasteryScore();
    await enrollment.save();
    await enrollment.populate('skillId');

    res.json({ success: true, data: enrollment });
  } catch (error) {
    console.error('❌ [Skill] updateTopicProgress failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/unenroll-level */
const unenrollFromLevel = async (req, res) => {
  try {
    const { level } = req.body;
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    enrollment.levels[level] = { enrolled: false, completed: false };
    enrollment.progress[level] = [];
    await enrollment.save();
    await enrollment.populate('skillId');

    res.json({ success: true, data: enrollment, message: `Unenrolled from ${level} level` });
  } catch (error) {
    console.error('❌ [Skill] unenrollFromLevel failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:id/enrollment-status */
const getSkillEnrollmentStatus = async (req, res) => {
  try {
    const enrollment = await SkillEnrollment.findOne({
      userId: req.user._id,
      skillId: req.params.id
    }).populate('skillId');
    if (!enrollment) {
      return res.json({ success: true, data: null, message: 'Not enrolled' });
    }
    res.json({ success: true, data: enrollment });
  } catch (error) {
    console.error('❌ [Skill] getSkillEnrollmentStatus failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/enrollments/my */
const getMySkillEnrollments = async (req, res) => {
  try {
    const enrollments = await SkillEnrollment.find({ userId: req.user._id })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });
    res.json({ success: true, data: enrollments });
  } catch (error) {
    console.error('❌ [Skill] getMySkillEnrollments failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /enrollments/me  &  GET /user/:id/enrollments  (same logic) */
const getMyEnrollments = async (req, res) => {
  try {
    const enrollments = await SkillEnrollment.find({ userId: req.user._id })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });
    res.json({ success: true, data: enrollments });
  } catch (error) {
    console.error('❌ [Skill] getMyEnrollments failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /user/:clerkUserId/enrollments */
const getUserEnrollments = async (req, res) => {
  try {
    const { clerkUserId } = req.params;
    const user = await User.findOne({ clerkUserId });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const enrollments = await SkillEnrollment.find({ userId: user._id })
      .populate('skillId')
      .sort({ lastAccessedAt: -1 });
    res.json({ success: true, data: enrollments });
  } catch (error) {
    console.error('❌ [Skill] getUserEnrollments failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ═══════════════════════════════════════════════════════
//  NEW — AI/LLM Skill Learning Module
// ═══════════════════════════════════════════════════════

/** POST /api/skills/analyze */
const analyzeSkillRequest = async (req, res) => {
  try {
    const validatedInput = skillAnalysisRequestSchema.parse(req.body);
    const analysis = await analyzeSkill(validatedInput.skillName, validatedInput);
    res.json({ success: true, data: analysis, message: `Skill analysis complete: ${analysis.status.toLowerCase()}` });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ success: false, message: 'Invalid request data', errors: error.errors });
    }
    console.error('❌ [Skill] analyzeSkillRequest failed:', error);

    const rawMessage = error?.message || 'Skill analysis failed';
    const userMessage = rawMessage.length > 250
      ? 'Skill generation failed due to an internal validation issue. Please try again with a simpler course name or later.'
      : rawMessage;

    res.status(500).json({
      success: false,
      message: userMessage,
      details: process.env.NODE_ENV === 'development' ? rawMessage : undefined,
    });
  }
};

/** POST /api/skills/create-generated */
const createGeneratedSkill = async (req, res) => {
  try {
    const { skillData, generationMetadata } = req.body;
    if (!skillData) return res.status(400).json({ success: false, message: 'Skill data is required' });

    const savedSkill = await saveGeneratedSkill(skillData, {
      ...generationMetadata,
      createdBy: req.user._id
    });
    res.status(201).json({ success: true, data: savedSkill, message: 'Skill roadmap created successfully' });
  } catch (error) {
    console.error('❌ [Skill] createGeneratedSkill failed:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create generated skill' });
  }
};

/** POST /api/skills/search */
const searchSkills = async (req, res) => {
  try {
    const { query, threshold = 0.75 } = req.body;
    if (!query) return res.status(400).json({ success: false, message: 'Search query is required' });

    const result = await semanticSkillSearch(query, threshold);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('❌ [Skill] searchSkills failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/enroll-enhanced */
const enrollInSkillEnhanced = async (req, res) => {
  try {
    const validatedInput = skillEnrollmentRequestSchema.parse({ skillId: req.params.id, ...req.body });
    const result = await enrollUserInSkill(req.user._id, req.params.id, validatedInput);
    await result.enrollment.populate('skillId');
    res.status(result.isNew ? 201 : 200).json({ success: true, data: result.enrollment, isNew: result.isNew });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ success: false, message: 'Invalid enrollment data', errors: error.errors });
    }
    console.error('❌ [Skill] enrollInSkillEnhanced failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:id/detailed */
const getDetailedSkill = async (req, res) => {
  try {
    const skill = await Skill.findById(req.params.id);
    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });

    const enrollment = await SkillEnrollment.findOne({ userId: req.user._id, skillId: req.params.id }).populate('skillId');
    const userLevel = enrollment?.currentLevel || 'beginner';
    const overview = await getSkillOverview(req.params.id, userLevel);

    let progressStats = { overallProgress: 0, levelsUnlocked: ['beginner'], completedModules: 0, totalModules: 3 };
    if (enrollment) {
      progressStats = {
        overallProgress: enrollment.overallProgress || 0,
        levelsUnlocked: Object.keys(enrollment.levels).filter(l => enrollment.isLevelUnlocked(l)),
        completedModules: Object.values(enrollment.levels).filter(l => l.completed).length,
        totalModules: 3
      };
    }

    res.json({ success: true, data: { skill, enrollment, overview: overview.overview, progressStats, isEnrolled: !!enrollment } });
  } catch (error) {
    console.error('❌ [Skill] getDetailedSkill failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:skillId/topics/:topicId/enriched */
const getEnrichedTopic = async (req, res) => {
  try {
    const { skillId, topicId } = req.params;
    const { expand = false, userLevel = 'beginner', includePractice = true } = req.query;
    const enrichedTopic = await getTopicWithResources(skillId, topicId);
    let aiExpansion = null;

    if (String(expand) === 'true') {
      try {
        aiExpansion = await expandTopicContent(skillId, topicId, {
          userLevel,
          includePractice: String(includePractice) !== 'false'
        });
      } catch (expansionError) {
        console.warn('⚠️ [Skill] expandTopicContent failed, returning resources only:', expansionError.message);
        aiExpansion = null;
      }
    }
    res.json({ success: true, data: { ...enrichedTopic, aiExpansion } });
  } catch (error) {
    console.error('❌ [Skill] getEnrichedTopic failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/enrich-resources */
const enrichSkillResourcesHandler = async (req, res) => {
  try {
    const result = await enrichSkillWithResources(req.params.id);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('❌ [Skill] enrichSkillResources failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/chat */
const skillChat = async (req, res) => {
  try {
    const { message, moduleId, topicId, userLevel, sessionId } = req.body;
    if (!message) return res.status(400).json({ success: false, message: 'Message is required' });

    const chatResult = await processSkillChatMessage(req.user._id, req.params.id, message, { moduleId, topicId, userLevel, sessionId });
    res.json({ success: true, data: chatResult });
  } catch (error) {
    console.error('❌ [Skill] skillChat failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:skillId/topics/:topicId/explain */
const explainSkillTopic = async (req, res) => {
  try {
    const { userLevel = 'beginner', explanationStyle = 'comprehensive' } = req.body;
    const explanation = await explainTopic(req.params.skillId, req.params.topicId, userLevel, explanationStyle);
    res.json({ success: true, data: explanation });
  } catch (error) {
    console.error('❌ [Skill] explainSkillTopic failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:id/overview */
const getSkillOverviewEnhanced = async (req, res) => {
  try {
    const { userLevel = 'beginner' } = req.query;
    const overview = await getSkillOverview(req.params.id, userLevel);
    const chatSummary = await getChatSessionSummary(req.user._id, req.params.id);
    res.json({ success: true, data: { ...overview, chatSummary } });
  } catch (error) {
    console.error('❌ [Skill] getSkillOverviewEnhanced failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:skillId/progress/update */
const updateLearningProgress = async (req, res) => {
  try {
    const { level, topicId, completed } = req.body;
    const enrollment = await SkillEnrollment.findOne({ userId: req.user._id, skillId: req.params.skillId });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    if (topicId && level) {
      const topic = (enrollment.progress[level] || []).find(p => p.topicId === topicId);
      if (topic) {
        topic.completed = completed;
        if (completed) topic.completedAt = new Date();
      }
    }

    enrollment.lastAccessedAt = new Date();
    enrollment.recalculateMasteryScore();
    await enrollment.save();

    res.json({ success: true, data: { enrollment, progressStats: { overallProgress: enrollment.overallProgress } } });
  } catch (error) {
    console.error('❌ [Skill] updateLearningProgress failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/modules/:moduleId/feedback */
const submitModuleFeedback = async (req, res) => {
  try {
    const { level, rating, feedback } = req.body;
    const { id: skillId, moduleId } = req.params;

    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level' });
    }
    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    const enrollment = await SkillEnrollment.findOne({ userId: req.user._id, skillId });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    let moduleEntry = enrollment.moduleProgress.find(m => m.level === level && m.moduleId === moduleId);
    if (!moduleEntry) {
      enrollment.moduleProgress.push({
        level,
        moduleId,
        rating,
        feedback,
        lastUpdatedAt: new Date()
      });
    } else {
      moduleEntry.rating = rating;
      moduleEntry.feedback = feedback;
      moduleEntry.lastUpdatedAt = new Date();
    }

    enrollment.recalculateMasteryScore();
    await enrollment.save();

    res.json({ success: true, data: enrollment, message: 'Module feedback saved' });
  } catch (error) {
    console.error('❌ [Skill] submitModuleFeedback failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/modules/:moduleId/quiz-score */
const submitQuizScore = async (req, res) => {
  try {
    const { level, topicId, score, maxScore = 100 } = req.body;
    const { id: skillId, moduleId } = req.params;

    if (!['beginner', 'intermediate', 'advanced'].includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level' });
    }

    const enrollment = await SkillEnrollment.findOne({ userId: req.user._id, skillId });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    const percentage = Math.max(0, Math.min(100, Math.round((Number(score) / Number(maxScore)) * 100)));
    enrollment.quizScores.push({
      level,
      moduleId,
      topicId,
      score: Number(score),
      maxScore: Number(maxScore),
      percentage,
      attemptedAt: new Date()
    });

    let moduleEntry = enrollment.moduleProgress.find(m => m.level === level && m.moduleId === moduleId);
    if (!moduleEntry) {
      enrollment.moduleProgress.push({
        level,
        moduleId,
        quizScore: percentage,
        lastUpdatedAt: new Date()
      });
    } else {
      moduleEntry.quizScore = percentage;
      moduleEntry.lastUpdatedAt = new Date();
    }

    enrollment.recalculateMasteryScore();
    await enrollment.save();

    res.json({ success: true, data: enrollment, message: 'Quiz score recorded' });
  } catch (error) {
    console.error('❌ [Skill] submitQuizScore failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:id/modules/:moduleId/complete */
const completeModule = async (req, res) => {
  try {
    const { level } = req.body;
    const { id: skillId, moduleId } = req.params;

    const enrollment = await SkillEnrollment.findOne({ userId: req.user._id, skillId });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    let moduleEntry = enrollment.moduleProgress.find(m => m.level === level && m.moduleId === moduleId);
    if (!moduleEntry) {
      enrollment.moduleProgress.push({
        level,
        moduleId,
        completed: true,
        completedAt: new Date(),
        lastUpdatedAt: new Date()
      });
    } else {
      moduleEntry.completed = true;
      moduleEntry.completedAt = new Date();
      moduleEntry.lastUpdatedAt = new Date();
    }

    enrollment.recalculateMasteryScore();
    await enrollment.save();
    res.json({ success: true, data: enrollment, message: 'Module marked completed' });
  } catch (error) {
    console.error('❌ [Skill] completeModule failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:id/analytics */
const getSkillAnalytics = async (req, res) => {
  try {
    const [enrollment] = await Promise.all([
      SkillEnrollment.findOne({ userId: req.user._id, skillId: req.params.id }).populate('skillId'),
      Skill.findById(req.params.id)
    ]);
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });

    const analytics = {
      enrollment: { enrolledAt: enrollment.createdAt, lastAccessed: enrollment.lastAccessedAt, currentLevel: enrollment.currentLevel },
      progress: {
        overall: enrollment.overallProgress,
        masteryScore: enrollment.masteryScore || 0,
        averageQuizScore: enrollment.getAverageQuizScore ? enrollment.getAverageQuizScore() : 0,
        moduleFeedbackCount: enrollment.moduleProgress?.filter(m => typeof m.rating === 'number').length || 0,
        byLevel: ['beginner', 'intermediate', 'advanced'].reduce((acc, level) => {
          acc[level] = {
            progress: enrollment.getLevelProgress(level),
            enrolled: enrollment.levels[level]?.enrolled || false,
            completed: enrollment.levels[level]?.completed || false
          };
          return acc;
        }, {})
      }
    };

    res.json({ success: true, data: analytics });
  } catch (error) {
    console.error('❌ [Skill] getSkillAnalytics failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:skillId/topics/:topicId/quiz
 *  Generate a short multiple-choice quiz for a specific topic using LLM.
 */
const generateTopicQuiz = async (req, res) => {
  try {
    const { skillId, topicId } = req.params;
    const requestedLevel = req.body?.level;

    const skill = await Skill.findById(skillId);
    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }

    // Locate topic across levels/modules/topics
    const levels = skill.levels?.length ? skill.levels : skill.roadmap || [];
    let targetTopic = null;
    let topicLevel = null;
    let moduleId = null;

    for (const level of levels) {
      const levelName = level.level || level.name;

      for (const topic of level.topics || []) {
        const id = topic.id || topic._id?.toString();
        if (id === topicId) {
          targetTopic = topic;
          topicLevel = levelName;
          break;
        }
      }
      if (targetTopic) break;

      for (const mod of level.modules || []) {
        for (const topic of mod.topics || []) {
          const id = topic.id || topic._id?.toString();
          if (id === topicId) {
            targetTopic = topic;
            topicLevel = levelName;
            moduleId = mod.id || mod._id?.toString();
            break;
          }
        }
        if (targetTopic) break;
      }
      if (targetTopic) break;
    }

    if (!targetTopic) {
      return res.status(404).json({ success: false, message: 'Topic not found' });
    }

    const effectiveLevel = requestedLevel || topicLevel || 'beginner';

    const learningOutcomes = Array.isArray(targetTopic.learningOutcomes)
      ? targetTopic.learningOutcomes
      : [];
    const subtopicTitles = Array.isArray(targetTopic.subtopics)
      ? targetTopic.subtopics.map(s => s.title).filter(Boolean)
      : [];

    const systemPrompt = [
      'You are an expert learning designer and assessment specialist.',
      'Create a short, focused quiz to check understanding of a single topic.',
      'Return ONLY strict JSON in this shape:',
      '{',
      '  "questions": [',
      '    {',
      '      "id": "q1",',
      '      "question": "...",',
      '      "options": ["A", "B", "C", "D"],',
      '      "correctIndex": 1,',
      '      "explanation": "Why this answer is correct in simple language"',
      '    }',
      '  ]',
      '}',
      'Use clear, concise language suitable for beginners to intermediates.',
      'Prefer conceptual understanding over memorization.',
    ].join(' ');

    const userPromptLines = [
      `Skill: "${skill.name}"`,
      `Level: ${effectiveLevel}`,
      `Topic title: "${targetTopic.title}"`,
      `Topic description: ${targetTopic.description}`,
    ];

    if (learningOutcomes.length) {
      userPromptLines.push('\nKey learning outcomes:');
      learningOutcomes.forEach((o, idx) => userPromptLines.push(`${idx + 1}. ${o}`));
    }
    if (subtopicTitles.length) {
      userPromptLines.push('\nSubtopics:');
      subtopicTitles.forEach((t, idx) => userPromptLines.push(`${idx + 1}. ${t}`));
    }

    userPromptLines.push(
      '\nGenerate 4–6 multiple-choice questions that cover the most important ideas.',
      'Each question must have exactly 4 options and one correct answer.'
    );

    const userPrompt = userPromptLines.join('\n');

    const raw = await callLLMWithFallback(userPrompt, {
      systemPrompt,
      temperature: 0.25,
      maxTokens: 1200,
      _label: 'TopicQuiz'
    });

    let parsed;
    try {
      parsed = parseJSONResponse(raw);
    } catch (parseError) {
      console.error('❌ [Skill] generateTopicQuiz parse failed:', parseError.message);
      return res.status(502).json({ success: false, message: 'Quiz generation failed. Please try again.' });
    }

    const rawQuestions = Array.isArray(parsed?.questions)
      ? parsed.questions
      : Array.isArray(parsed)
        ? parsed
        : [];

    const questions = rawQuestions
      .map((q, index) => {
        const options = Array.isArray(q.options) ? q.options.filter(Boolean).slice(0, 4) : [];
        if (options.length < 2) return null;

        let correctIndex = typeof q.correctIndex === 'number' ? q.correctIndex : 0;
        if (correctIndex < 0 || correctIndex >= options.length) correctIndex = 0;

        return {
          id: q.id || `q${index + 1}`,
          question: q.question || `Question ${index + 1}`,
          options,
          correctIndex,
          explanation: q.explanation || ''
        };
      })
      .filter(Boolean)
      .slice(0, 6);

    if (!questions.length) {
      return res.status(502).json({ success: false, message: 'Quiz generation did not return valid questions.' });
    }

    res.json({
      success: true,
      data: {
        skillId,
        topicId,
        moduleId: moduleId || null,
        level: effectiveLevel,
        questions
      }
    });
  } catch (error) {
    console.error('❌ [Skill] generateTopicQuiz failed:', error);
    res.status(500).json({ success: false, message: 'Unable to generate quiz right now. Please try again later.' });
  }
};

// ═══════════════════════════════════════════════════════
//  EXPORTS
// ═══════════════════════════════════════════════════════
module.exports = {
  // Legacy CRUD
  getSkills,
  getSkillById,

  // Legacy enrollment
  enrollInSkill,
  unenrollFromSkill,
  updateProgress,
  getSkillEnrollment,
  getSkillProgress,

  // Level-based enrollment
  enrollInLevel,
  completeLevel,
  updateTopicProgress,
  unenrollFromLevel,
  getSkillEnrollmentStatus,
  getMySkillEnrollments,

  // Cross-route helpers
  getMyEnrollments,
  getUserEnrollments,

  // AI/LLM skill learning
  analyzeSkillRequest,
  createGeneratedSkill,
  searchSkills,
  enrollInSkillEnhanced,
  getDetailedSkill,
  getEnrichedTopic,
  enrichSkillResources: enrichSkillResourcesHandler,
  skillChat,
  explainSkillTopic,
  submitModuleFeedback,
  submitQuizScore,
  completeModule,
  getSkillOverviewEnhanced,
  updateLearningProgress,
  getSkillAnalytics,
  generateTopicQuiz
};
