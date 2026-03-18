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

// ═══════════════════════════════════════════════════════
//  LEGACY — Basic Skill CRUD
// ═══════════════════════════════════════════════════════

/** GET /api/skills */
const getSkills = async (req, res) => {
  try {
    const { trending } = req.query;
    const filter = trending === 'true' ? { status: 'active', trending: true } : { status: 'active' };
    const skills = await Skill.find(filter)
      .select('name description category icon slug difficulty enrollmentCount trending status isLLMGenerated generationMetadata enrichmentStatus features roadmap levels')
      .sort(trending === 'true' ? { trending: -1, enrollmentCount: -1 } : { name: 1 })
      .lean();

    res.json({ success: true, data: skills });
  } catch (error) {
    console.error('❌ [Skill] getSkills failed:', error);
    res.status(500).json({ success: false, message: error.message });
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

    if (analysis.status === 'GENERATED' && analysis.skill) {
      const savedSkill = await saveGeneratedSkill(analysis.skill, {
        createdBy: req.user._id,
        source: 'analyze_skill_request',
        requestedSkillName: validatedInput.skillName,
        validation: analysis.validation
      });

      const enrollmentResult = await enrollUserInSkill(req.user._id, savedSkill._id, {
        autoStartBeginner: true
      });

      enrichSkillWithResources(savedSkill._id).catch(err =>
        console.error('Background resource enrichment failed:', err)
      );

      return res.status(201).json({
        success: true,
        data: {
          ...analysis,
          status: 'GENERATED_SAVED_ENROLLED',
          action: 'created_and_enrolled',
          skill: savedSkill,
          savedSkillId: savedSkill._id,
          enrollment: enrollmentResult.enrollment,
          enrollmentCreated: enrollmentResult.isNew
        },
        message: 'Skill generated, stored, and enrolled at beginner level'
      });
    }

    res.json({ success: true, data: analysis, message: `Skill analysis complete: ${analysis.status.toLowerCase()}` });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ success: false, message: 'Invalid request data', errors: error.errors });
    }
    console.error('❌ [Skill] analyzeSkillRequest failed:', error);
    res.status(500).json({ success: false, message: error.message || 'Skill analysis failed' });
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

    enrichSkillWithResources(savedSkill._id).catch(err =>
      console.error('Background resource enrichment failed:', err)
    );

    res.status(201).json({ success: true, data: savedSkill, message: 'Skill created' });
  } catch (error) {
    console.error('❌ [Skill] createGeneratedSkill failed:', error);
    res.status(500).json({ success: false, message: error.message });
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
      aiExpansion = await expandTopicContent(skillId, topicId, {
        userLevel,
        includePractice: String(includePractice) !== 'false'
      });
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
  getSkillAnalytics
};
