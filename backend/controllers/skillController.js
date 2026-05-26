const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const QuizAttempt = require('../models/QuizAttempt');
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
const { enrichSkillWithResources, getTopicWithResources, getTopicUnitsWithResources } = require('../services/skillResourceService');
const { processSkillChatMessage, getSkillOverview, explainTopic, getChatSessionSummary } = require('../services/skillChatService');
const { skillAnalysisRequestSchema, skillEnrollmentRequestSchema } = require('../schemas/skillLearningSchema');
const { ensureSkillCompletionCertificate } = require('../services/certificateService');
const { callWithCascade, parseJSONResponse } = require('../services/roadmapLLMService');

const VALID_LEVELS = ['beginner', 'intermediate', 'advanced'];
const parseQuizPassThreshold = () => {
  const parsed = Number.parseInt(process.env.SKILL_QUIZ_PASS_THRESHOLD, 10);
  if (!Number.isFinite(parsed)) return 70;
  return Math.max(1, Math.min(100, parsed));
};

const QUIZ_PASS_THRESHOLD = parseQuizPassThreshold();
const QUIZ_RETRY_COOLDOWN_MS = 5 * 60 * 1000;

const normalizeId = (value) => (value === undefined || value === null ? '' : String(value));
const escapeRegexLiteral = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isNotFoundError = (error) => /not found/i.test(error?.message || '');

const sortByOrder = (items = []) => {
  return items
    .map((item, index) => ({
      item,
      index,
      order: Number.isFinite(Number(item?.order)) ? Number(item.order) : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => (a.order - b.order) || (a.index - b.index))
    .map(({ item }) => item);
};

const getLevelDataFromSkill = (skill, levelName) => {
  if (!skill || !levelName) return null;

  const levelFromLevels = (skill.levels || []).find(
    (level) => (level.level || level.name) === levelName
  );
  return levelFromLevels || null;
};

const getOrderedTopicsForLevel = (skill, levelName) => {
  const levelData = getLevelDataFromSkill(skill, levelName);
  if (!levelData) return [];

  const orderedTopics = [];

  if (Array.isArray(levelData.modules) && levelData.modules.length) {
    const sortedModules = sortByOrder(levelData.modules);
    sortedModules.forEach((module) => {
      const moduleId = normalizeId(module.id || module._id);
      sortByOrder(module.topics || []).forEach((topic) => {
        const topicId = normalizeId(topic.id || topic._id);
        if (!topicId) return;
        orderedTopics.push({ topicId, moduleId: moduleId || null, topic });
      });
    });
  }

  if (!orderedTopics.length) {
    sortByOrder(levelData.topics || []).forEach((topic) => {
      const topicId = normalizeId(topic.id || topic._id);
      if (!topicId) return;
      orderedTopics.push({ topicId, moduleId: null, topic });
    });
  }

  return orderedTopics;
};

const getQuizAttemptStatsByTopic = (enrollment, levelName) => {
  const stats = new Map();

  for (const attempt of enrollment.quizScores || []) {
    if (attempt.level !== levelName) continue;

    const topicId = normalizeId(attempt.topicId);
    if (!topicId) continue;

    const percentage = Number(attempt.percentage);
    const attemptedAtTs = new Date(attempt.attemptedAt || 0).getTime() || 0;

    const current = stats.get(topicId) || {
      attempts: 0,
      bestScore: 0,
      lastScore: null,
      lastAttemptedAtTs: 0,
    };

    current.attempts += 1;

    if (Number.isFinite(percentage)) {
      current.bestScore = Math.max(current.bestScore, percentage);
      if (attemptedAtTs >= current.lastAttemptedAtTs) {
        current.lastAttemptedAtTs = attemptedAtTs;
        current.lastScore = percentage;
      }
    }

    stats.set(topicId, current);
  }

  return stats;
};

const buildDefaultTopicProgress = (topicId) => ({
  topicId,
  completed: false,
  completedAt: null,
  completedUnitIds: [],
  quizPassed: false,
  quizPassedAt: null,
  lastQuizScore: null,
  bestQuizScore: 0,
  quizAttempts: 0,
});

const ensureOrderedTopicProgress = (enrollment, levelName, orderedTopicIds) => {
  if (!enrollment.progress[levelName]) {
    enrollment.progress[levelName] = [];
  }

  const existingProgress = enrollment.progress[levelName] || [];
  const existingByTopicId = new Map();

  existingProgress.forEach((entry) => {
    const topicId = normalizeId(entry.topicId);
    if (!topicId) return;
    existingByTopicId.set(topicId, entry);
  });

  const quizStatsByTopic = getQuizAttemptStatsByTopic(enrollment, levelName);

  const normalizedOrderedProgress = orderedTopicIds.map((topicId) => {
    const existing = existingByTopicId.get(topicId);
    const quizStats = quizStatsByTopic.get(topicId);

    const bestQuizScore = Math.max(Number(existing?.bestQuizScore || 0), Number(quizStats?.bestScore || 0));
    const quizAttempts = Math.max(Number(existing?.quizAttempts || 0), Number(quizStats?.attempts || 0));
    const lastQuizScore = Number.isFinite(Number(existing?.lastQuizScore))
      ? Number(existing.lastQuizScore)
      : (quizStats?.lastScore ?? null);

    return {
      ...buildDefaultTopicProgress(topicId),
      ...(existing ? existing.toObject?.() || existing : {}),
      topicId,
      bestQuizScore,
      quizAttempts,
      lastQuizScore,
      quizPassed: Boolean(existing?.quizPassed || bestQuizScore >= QUIZ_PASS_THRESHOLD),
    };
  });

  const topicIdSet = new Set(orderedTopicIds);
  const extraProgress = existingProgress.filter((entry) => !topicIdSet.has(normalizeId(entry.topicId)));

  enrollment.progress[levelName] = [...normalizedOrderedProgress, ...extraProgress];

  const persistedByTopicId = new Map();
  (enrollment.progress[levelName] || []).forEach((entry) => {
    const topicId = normalizeId(entry.topicId);
    if (!topicId) return;
    persistedByTopicId.set(topicId, entry);
  });

  return orderedTopicIds
    .map((topicId) => persistedByTopicId.get(topicId))
    .filter(Boolean);
};

const isTopicUnlockedByIndex = (orderedProgress, topicIndex) => {
  if (topicIndex === 0) return true;
  const previousTopic = orderedProgress[topicIndex - 1];
  return Boolean(previousTopic?.completed && previousTopic?.quizPassed);
};

const resetTopicProgress = (topicProgress) => {
  topicProgress.completed = false;
  topicProgress.completedAt = null;
  topicProgress.completedUnitIds = [];
  topicProgress.quizPassed = false;
  topicProgress.quizPassedAt = null;
  topicProgress.lastQuizScore = null;
  topicProgress.bestQuizScore = 0;
  topicProgress.quizAttempts = 0;
};

const getLatestQuizAttemptForTopic = (enrollment, level, topicId) => {
  const normalizedTopicId = normalizeId(topicId);

  const attempts = (enrollment.quizScores || [])
    .filter((attempt) => attempt.level === level && normalizeId(attempt.topicId) === normalizedTopicId)
    .sort((a, b) => new Date(b.attemptedAt || 0).getTime() - new Date(a.attemptedAt || 0).getTime());

  return attempts[0] || null;
};

const getQuizRetryInfo = (latestAttempt) => {
  if (!latestAttempt) return null;

  const latestPercentage = Number(latestAttempt.percentage);
  // Cooldown applies only after a failed attempt.
  if (Number.isFinite(latestPercentage) && latestPercentage >= QUIZ_PASS_THRESHOLD) {
    return null;
  }

  const attemptedAtMs = new Date(latestAttempt.attemptedAt || latestAttempt.completedAt || 0).getTime();
  if (!attemptedAtMs) return null;

  const retryAtMs = attemptedAtMs + QUIZ_RETRY_COOLDOWN_MS;
  const remainingMs = retryAtMs - Date.now();
  if (remainingMs <= 0) return null;

  return {
    retryAtMs,
    remainingMs,
    retryAfterSeconds: Math.ceil(remainingMs / 1000),
  };
};

/**
 * Check quiz cooldown by querying QuizAttempt collection first (indexed),
 * falling back to embedded quizScores[] for pre-migration data.
 */
const checkQuizCooldown = async (userId, skillId, enrollment, level, topicId) => {
  const normalizedTopicId = normalizeId(topicId);

  // Fast indexed query on QuizAttempt collection
  const dbAttempt = await QuizAttempt.findOne({
    userId,
    skillId,
    level,
    topicId: normalizedTopicId,
  }).sort({ completedAt: -1 }).lean();

  if (dbAttempt) {
    return getQuizRetryInfo({
      percentage: dbAttempt.percentage,
      attemptedAt: dbAttempt.completedAt,
    });
  }

  // Fallback: scan embedded array (handles pre-migration attempts)
  const embeddedAttempt = getLatestQuizAttemptForTopic(enrollment, level, normalizedTopicId);
  return getQuizRetryInfo(embeddedAttempt);
};

// ═══════════════════════════════════════════════════════
//  LEGACY — Basic Skill CRUD
// ═══════════════════════════════════════════════════════

/** GET /api/skills */
const getSkills = async (req, res) => {
  try {
    const { trending } = req.query;

    const isTrending = trending === 'true';
    const filter = { status: 'active' };

    if (typeof req.query.categories === 'string') {
      const categories = req.query.categories
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
      if (categories.length > 0) {
        filter.category = { $in: categories };
      }
    }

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
        .select('name description category icon slug difficulty enrollmentCount trending status isLLMGenerated generationMetadata enrichmentStatus features levels')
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
    const skill = await Skill.findById(req.params.id).select('-roadmap').lean();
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

    const beginnerTopics = getOrderedTopicsForLevel(skill, 'beginner');

    enrollment = await SkillEnrollment.create({
      userId,
      skillId,
      levels: { beginner: { enrolled: true, enrolledAt: new Date() } },
      progress: {
        beginner: beginnerTopics.map((topic) => ({
          topicId: topic.topicId,
          completed: false,
          completedUnitIds: [],
        }))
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

    const skill = await Skill.findById(req.params.id);
    if (skill && skill.enrollmentCount > 0) {
      skill.enrollmentCount -= 1;
      await skill.save();
    }
    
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

    if (!VALID_LEVELS.includes(level)) {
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

    const isNewBeginnerEnrollment = level === 'beginner' && (!enrollment.levels || !enrollment.levels.beginner || !enrollment.levels.beginner.enrolledAt);

    enrollment.levels[level] = { enrolled: true, enrolledAt: new Date(), completed: false };

    const levelTopics = getOrderedTopicsForLevel(skill, level);
    enrollment.progress[level] = levelTopics.map((topic) => ({
      topicId: topic.topicId,
      completed: false,
      completedUnitIds: [],
    }));

    if (isNewBeginnerEnrollment) {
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
    if (!VALID_LEVELS.includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level' });
    }

    const [skill, enrollment] = await Promise.all([
      Skill.findById(req.params.id),
      SkillEnrollment.findOne({
        userId: req.user._id,
        skillId: req.params.id
      })
    ]);

    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    if (!enrollment.levels[level]?.enrolled) {
      return res.status(400).json({ success: false, message: 'Not enrolled in this level' });
    }

    const orderedTopics = getOrderedTopicsForLevel(skill, level);
    const orderedTopicIds = orderedTopics.map((topic) => topic.topicId);
    const orderedProgress = ensureOrderedTopicProgress(enrollment, level, orderedTopicIds);
    const allDone = orderedProgress.length > 0
      && orderedProgress.every((topicProgress) => topicProgress.completed && topicProgress.quizPassed);

    if (!allDone) {
      return res.status(400).json({
        success: false,
        message: `Complete all topics and pass every quiz with at least ${QUIZ_PASS_THRESHOLD}% first`
      });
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
    const { level, topicId, completed, unitId } = req.body;
    if (!VALID_LEVELS.includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level' });
    }

    const normalizedTopicId = normalizeId(topicId);
    if (!normalizedTopicId) {
      return res.status(400).json({ success: false, message: 'topicId is required' });
    }

    const [skill, enrollment] = await Promise.all([
      Skill.findById(req.params.id),
      SkillEnrollment.findOne({
        userId: req.user._id,
        skillId: req.params.id
      })
    ]);

    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    if (!enrollment.levels[level]?.enrolled) {
      return res.status(400).json({ success: false, message: `Not enrolled in ${level} level` });
    }

    const orderedTopics = getOrderedTopicsForLevel(skill, level);
    const orderedTopicIds = orderedTopics.map((topic) => topic.topicId);
    const topicIndex = orderedTopicIds.indexOf(normalizedTopicId);

    if (topicIndex === -1) {
      return res.status(404).json({ success: false, message: 'Topic not found in this level' });
    }

    const orderedProgress = ensureOrderedTopicProgress(enrollment, level, orderedTopicIds);
    const targetTopicProgress = orderedProgress[topicIndex];

    const targetTopicMeta = orderedTopics[topicIndex];
    const topicUnitIds = sortByOrder(targetTopicMeta?.topic?.subtopics || [])
      .map((unit, index) => normalizeId(unit?.id || unit?._id || `${normalizedTopicId}-unit-${index}`))
      .filter(Boolean);

    if (completed) {
      if (!isTopicUnlockedByIndex(orderedProgress, topicIndex)) {
        return res.status(400).json({
          success: false,
          message: 'Complete and pass the previous topic quiz before unlocking this topic'
        });
      }
      if (unitId) {
        const normalizedUnitId = normalizeId(unitId);
        if (!normalizedUnitId) {
          return res.status(400).json({ success: false, message: 'unitId is invalid' });
        }
        if (topicUnitIds.length === 0) {
          return res.status(400).json({ success: false, message: 'No units found for this topic' });
        }
        if (!topicUnitIds.includes(normalizedUnitId)) {
          return res.status(404).json({ success: false, message: 'Unit not found in this topic' });
        }

        const completedUnitSet = new Set((targetTopicProgress.completedUnitIds || []).map(normalizeId));
        completedUnitSet.add(normalizedUnitId);
        targetTopicProgress.completedUnitIds = Array.from(completedUnitSet);
        const allUnitsCompleted = topicUnitIds.every((id) => completedUnitSet.has(id));
        targetTopicProgress.completed = allUnitsCompleted;
        targetTopicProgress.completedAt = allUnitsCompleted ? new Date() : null;
      } else {
        targetTopicProgress.completed = true;
        targetTopicProgress.completedAt = new Date();
        if (topicUnitIds.length > 0) {
          targetTopicProgress.completedUnitIds = [...topicUnitIds];
        }
      }
    } else {
      // Reset this topic and all following topics to keep progression invariants intact.
      if (unitId) {
        const normalizedUnitId = normalizeId(unitId);
        const completedUnitSet = new Set((targetTopicProgress.completedUnitIds || []).map(normalizeId));
        completedUnitSet.delete(normalizedUnitId);
        targetTopicProgress.completedUnitIds = Array.from(completedUnitSet);
        targetTopicProgress.completed = false;
        targetTopicProgress.completedAt = null;
        targetTopicProgress.quizPassed = false;
        targetTopicProgress.quizPassedAt = null;
        targetTopicProgress.lastQuizScore = null;
        targetTopicProgress.bestQuizScore = 0;
        targetTopicProgress.quizAttempts = 0;

        const resetTopicIds = orderedTopicIds.slice(topicIndex + 1);
        orderedProgress.slice(topicIndex + 1).forEach((topicProgress) => resetTopicProgress(topicProgress));

        const resetTopicIdSet = new Set([normalizedTopicId, ...resetTopicIds]);
        enrollment.quizScores = (enrollment.quizScores || []).filter(
          (attempt) => !(attempt.level === level && resetTopicIdSet.has(normalizeId(attempt.topicId)))
        );
      } else {
        const resetTopicIds = orderedTopicIds.slice(topicIndex);
        orderedProgress.slice(topicIndex).forEach((topicProgress) => resetTopicProgress(topicProgress));

        const resetTopicIdSet = new Set(resetTopicIds);
        enrollment.quizScores = (enrollment.quizScores || []).filter(
          (attempt) => !(attempt.level === level && resetTopicIdSet.has(normalizeId(attempt.topicId)))
        );
      }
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

    if (level === 'beginner') {
      const skill = await Skill.findById(req.params.id);
      if (skill && skill.enrollmentCount > 0) {
        skill.enrollmentCount -= 1;
        await skill.save();
      }
    }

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

    // Auto-persist generated roadmaps so clients do not need a second
    // /create-generated call after a successful analyze response.
    if (analysis.status === 'GENERATED' && analysis.skill) {
      const savedSkill = await saveGeneratedSkill(analysis.skill, {
        createdBy: req.user?._id,
        source: 'analyze_auto_save'
      });

      return res.status(201).json({
        success: true,
        data: {
          ...analysis,
          status: 'GENERATED_AND_SAVED',
          action: 'ready_to_enroll',
          skill: savedSkill,
          savedSkillId: savedSkill._id
        },
        message: 'Skill generated and saved successfully'
      });
    }

    res.json({ success: true, data: analysis, message: `Skill analysis complete: ${analysis.status.toLowerCase()}` });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ success: false, message: 'Invalid request data', errors: error.errors });
    }
    if (error?.statusCode === 400 || error?.code === 'INVALID_SKILL_INPUT') {
      return res.status(400).json({ 
        success: false, 
        message: error.message,
        suggestions: error.suggestions,
        type: error.type
      });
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

    const skillName = String(skillData.name || skillData.skillName || '').trim();
    if (skillName) {
      const existingSkill = await Skill.findOne({
        name: { $regex: `^${escapeRegexLiteral(skillName)}$`, $options: 'i' }
      });

      if (existingSkill) {
        return res.status(200).json({
          success: true,
          data: existingSkill,
          isExisting: true,
          message: 'Skill roadmap already exists'
        });
      }
    }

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
    const skill = await Skill.findById(req.params.id).select('-roadmap').lean();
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
    res.status(isNotFoundError(error) ? 404 : 500).json({ success: false, message: error.message });
  }
};

/** POST /api/skills/:skillId/topics/:topicId/unit-resources */
const getTopicUnitResources = async (req, res) => {
  try {
    const { skillId, topicId } = req.params;
    const result = await getTopicUnitsWithResources(skillId, topicId);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('❌ [Skill] getTopicUnitResources failed:', error);
    res.status(isNotFoundError(error) ? 404 : 500).json({ success: false, message: error.message });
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
  req.params.id = req.params.skillId;
  return updateTopicProgress(req, res);
};

/** POST /api/skills/:id/modules/:moduleId/feedback */
const submitModuleFeedback = async (req, res) => {
  try {
    const { level, rating, feedback } = req.body;
    const { id: skillId, moduleId } = req.params;

    if (!VALID_LEVELS.includes(level)) {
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
    const { level, topicId, score, maxScore = 100, questions: submittedQuestions, startedAt: clientStartedAt } = req.body;
    const { id: skillId, moduleId } = req.params;

    if (!VALID_LEVELS.includes(level)) {
      return res.status(400).json({ success: false, message: 'Invalid level' });
    }

    const normalizedTopicId = normalizeId(topicId);
    if (!normalizedTopicId) {
      return res.status(400).json({ success: false, message: 'topicId is required' });
    }

    const numericScore = Number(score);
    const numericMaxScore = Number(maxScore);
    if (!Number.isFinite(numericScore) || !Number.isFinite(numericMaxScore) || numericMaxScore <= 0) {
      return res.status(400).json({ success: false, message: 'score and maxScore must be valid numbers' });
    }

    const [skill, enrollment] = await Promise.all([
      Skill.findById(skillId),
      SkillEnrollment.findOne({ userId: req.user._id, skillId })
    ]);

    if (!skill) return res.status(404).json({ success: false, message: 'Skill not found' });
    if (!enrollment) return res.status(404).json({ success: false, message: 'Not enrolled' });
    if (!enrollment.levels[level]?.enrolled) {
      return res.status(400).json({ success: false, message: `Not enrolled in ${level} level` });
    }

    const orderedTopics = getOrderedTopicsForLevel(skill, level);
    const orderedTopicIds = orderedTopics.map((topic) => topic.topicId);
    const topicIndex = orderedTopicIds.indexOf(normalizedTopicId);

    if (topicIndex === -1) {
      return res.status(404).json({ success: false, message: 'Topic not found in this level' });
    }

    const orderedProgress = ensureOrderedTopicProgress(enrollment, level, orderedTopicIds);
    const targetTopicProgress = orderedProgress[topicIndex];

    if (!isTopicUnlockedByIndex(orderedProgress, topicIndex)) {
      return res.status(400).json({
        success: false,
        message: 'Complete and pass the previous topic quiz before attempting this quiz'
      });
    }

    if (!targetTopicProgress.completed) {
      return res.status(400).json({
        success: false,
        message: 'Complete this topic first to unlock its quiz'
      });
    }

    // Cooldown check — indexed query on QuizAttempt, fallback to embedded
    const retryInfo = await checkQuizCooldown(req.user._id, skillId, enrollment, level, normalizedTopicId);
    if (retryInfo) {
      return res.status(429).json({
        success: false,
        message: `Retry available in ${Math.ceil(retryInfo.remainingMs / 60000)} minute(s).`,
        retryAfterSeconds: retryInfo.retryAfterSeconds,
        retryAt: new Date(retryInfo.retryAtMs).toISOString(),
      });
    }

    // ── Build answers array & server-side score if questions provided ──
    let percentage;
    let isPassed;
    let embeddedAnswers = [];
    let rawCorrectCount = numericScore;
    let rawTotalQuestions = numericMaxScore;

    if (Array.isArray(submittedQuestions) && submittedQuestions.length > 0) {
      // Server-side re-validation: compute score from submitted answers
      embeddedAnswers = submittedQuestions.map((q, idx) => {
        const selected = typeof q.selectedIndex === 'number' ? q.selectedIndex : -1;
        const correct = typeof q.correctIndex === 'number' ? q.correctIndex : -1;
        return {
          questionId: q.questionId || `q${idx + 1}`,
          questionText: String(q.questionText || '').slice(0, 2000),
          options: (Array.isArray(q.options) ? q.options : []).map(String).slice(0, 6),
          correctIndex: correct,
          selectedIndex: selected,
          isCorrect: selected >= 0 && selected === correct,
          explanation: String(q.explanation || '').slice(0, 1000),
          order: idx + 1,
        };
      });

      rawCorrectCount = embeddedAnswers.filter((a) => a.isCorrect).length;
      rawTotalQuestions = embeddedAnswers.length;
      percentage = Math.max(0, Math.min(100, Math.round((rawCorrectCount / rawTotalQuestions) * 100)));
      isPassed = percentage >= QUIZ_PASS_THRESHOLD;
    } else {
      // Backwards compat: trust client-provided score (no answer data)
      percentage = Math.max(0, Math.min(100, Math.round((numericScore / numericMaxScore) * 100)));
      isPassed = percentage >= QUIZ_PASS_THRESHOLD;
    }

    // ── Duration tracking ──
    const completedAt = new Date();
    let durationSeconds = null;
    const parsedStartedAt = clientStartedAt ? new Date(clientStartedAt) : null;
    if (parsedStartedAt && !isNaN(parsedStartedAt.getTime())) {
      const diffMs = completedAt.getTime() - parsedStartedAt.getTime();
      // Sanity: ignore durations < 0 or > 1 hour
      if (diffMs > 0 && diffMs < 3600000) {
        durationSeconds = Math.round(diffMs / 1000);
      }
    }

    // ── 1. Write to QuizAttempt (source of truth) ──
    let quizAttempt;
    try {
      quizAttempt = await QuizAttempt.create({
        userId: req.user._id,
        skillId,
        enrollmentId: enrollment._id,
        level,
        moduleId: moduleId || null,
        topicId: normalizedTopicId,
        score: rawCorrectCount,
        maxScore: rawTotalQuestions,
        percentage,
        passed: isPassed,
        durationSeconds,
        startedAt: parsedStartedAt,
        completedAt,
        answers: embeddedAnswers,
      });
    } catch (attemptError) {
      console.error('❌ [Skill] QuizAttempt.create failed:', attemptError);
      return res.status(500).json({ success: false, message: 'Failed to record quiz attempt' });
    }

    // ── 2. Update embedded cache (backwards compat, best-effort) ──
    enrollment.quizScores.push({
      level,
      moduleId,
      topicId: normalizedTopicId,
      score: numericScore,
      maxScore: numericMaxScore,
      percentage,
      attemptedAt: completedAt
    });

    targetTopicProgress.quizAttempts = Number(targetTopicProgress.quizAttempts || 0) + 1;
    targetTopicProgress.lastQuizScore = percentage;
    targetTopicProgress.bestQuizScore = Math.max(Number(targetTopicProgress.bestQuizScore || 0), percentage);
    if (isPassed) {
      targetTopicProgress.quizPassed = true;
      targetTopicProgress.quizPassedAt = targetTopicProgress.quizPassedAt || completedAt;
    }

    let moduleEntry = enrollment.moduleProgress.find(m => m.level === level && m.moduleId === moduleId);
    if (!moduleEntry) {
      enrollment.moduleProgress.push({
        level,
        moduleId,
        quizScore: percentage,
        lastUpdatedAt: completedAt
      });
    } else {
      moduleEntry.quizScore = percentage;
      moduleEntry.lastUpdatedAt = completedAt;
    }

    enrollment.recalculateMasteryScore();
    await enrollment.save();

    res.json({
      success: true,
      data: enrollment,
      assessment: {
        attemptId: quizAttempt._id,
        topicId: normalizedTopicId,
        score: percentage,
        passed: isPassed,
        passingScore: QUIZ_PASS_THRESHOLD,
        correctCount: rawCorrectCount,
        totalQuestions: rawTotalQuestions,
      },
      message: isPassed
        ? `Quiz passed! ${percentage}% achieved.`
        : `Quiz submitted. You need at least ${QUIZ_PASS_THRESHOLD}% to unlock the next topic.`
    });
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
    const levels = Array.isArray(skill.levels) ? skill.levels : [];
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

    const effectiveLevel = topicLevel || requestedLevel || 'beginner';
    if (!VALID_LEVELS.includes(effectiveLevel)) {
      return res.status(400).json({ success: false, message: 'Invalid level for topic quiz' });
    }

    const enrollment = await SkillEnrollment.findOne({ userId: req.user._id, skillId });
    if (!enrollment) {
      return res.status(403).json({ success: false, message: 'Enroll in this skill to attempt quizzes' });
    }
    if (!enrollment.levels[effectiveLevel]?.enrolled) {
      return res.status(403).json({ success: false, message: `You are not enrolled in ${effectiveLevel} level` });
    }

    const orderedTopics = getOrderedTopicsForLevel(skill, effectiveLevel);
    const orderedTopicIds = orderedTopics.map((topic) => topic.topicId);
    const normalizedTopicId = normalizeId(topicId);
    const topicIndex = orderedTopicIds.indexOf(normalizedTopicId);

    if (topicIndex === -1) {
      return res.status(404).json({ success: false, message: 'Topic not found in this level' });
    }

    const orderedProgress = ensureOrderedTopicProgress(enrollment, effectiveLevel, orderedTopicIds);
    if (!isTopicUnlockedByIndex(orderedProgress, topicIndex)) {
      return res.status(403).json({
        success: false,
        message: 'Complete and pass the previous topic quiz to unlock this quiz'
      });
    }

    if (!orderedProgress[topicIndex]?.completed) {
      return res.status(403).json({
        success: false,
        message: 'Complete this topic first to unlock its quiz'
      });
    }

    const retryInfo = await checkQuizCooldown(req.user._id, skillId, enrollment, effectiveLevel, normalizedTopicId);
    if (retryInfo) {
      return res.status(429).json({
        success: false,
        message: `Retry available in ${Math.ceil(retryInfo.remainingMs / 60000)} minute(s).`,
        retryAfterSeconds: retryInfo.retryAfterSeconds,
        retryAt: new Date(retryInfo.retryAtMs).toISOString(),
      });
    }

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

    const raw = await callWithCascade('CHAT', userPrompt, {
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
//  QUIZ HISTORY — New QuizAttempt-backed endpoints
// ═══════════════════════════════════════════════════════

/** GET /api/skills/:skillId/topics/:topicId/quiz-history */
const getTopicQuizHistory = async (req, res) => {
  try {
    const { skillId, topicId } = req.params;
    const { includeAnswers = 'false', page = 1, limit = 5 } = req.query;
    const normalizedTopicId = normalizeId(topicId);

    if (!normalizedTopicId) {
      return res.status(400).json({ success: false, message: 'topicId is required' });
    }

    const skip = (Number(page) - 1) * Number(limit);
    const selectFields = includeAnswers === 'true' ? '' : '-answers';

    const [attempts, totalCount] = await Promise.all([
      QuizAttempt.find({
        userId: req.user._id,
        skillId,
        topicId: normalizedTopicId,
      })
        .select(selectFields)
        .sort({ completedAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      QuizAttempt.countDocuments({
        userId: req.user._id,
        skillId,
        topicId: normalizedTopicId,
      })
    ]);

    const bestAttempt = await QuizAttempt.findOne({
      userId: req.user._id,
      skillId,
      topicId: normalizedTopicId,
    }).sort({ percentage: -1 }).select('percentage').lean();

    const lastAttempt = await QuizAttempt.findOne({
      userId: req.user._id,
      skillId,
      topicId: normalizedTopicId,
    }).sort({ completedAt: -1 }).select('percentage').lean();

    const hasPassedAttempt = await QuizAttempt.exists({
      userId: req.user._id,
      skillId,
      topicId: normalizedTopicId,
      passed: true
    });

    res.json({
      success: true,
      data: {
        topicId: normalizedTopicId,
        totalAttempts: totalCount,
        bestScore: bestAttempt?.percentage || 0,
        lastScore: lastAttempt?.percentage || null,
        hasPassed: !!hasPassedAttempt,
        attempts,
        hasMore: totalCount > (skip + attempts.length),
        page: Number(page),
        totalPages: Math.ceil(totalCount / Number(limit))
      },
    });
  } catch (error) {
    console.error('❌ [Skill] getTopicQuizHistory failed:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/skills/:skillId/quiz-attempts/:attemptId */
const getQuizAttemptDetail = async (req, res) => {
  try {
    const { skillId, attemptId } = req.params;

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      userId: req.user._id,
      skillId,
    }).lean();

    if (!attempt) {
      return res.status(404).json({ success: false, message: 'Quiz attempt not found' });
    }

    res.json({ success: true, data: attempt });
  } catch (error) {
    console.error('❌ [Skill] getQuizAttemptDetail failed:', error);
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
  getTopicUnitResources,
  enrichSkillResources: enrichSkillResourcesHandler,
  skillChat,
  explainSkillTopic,
  submitModuleFeedback,
  submitQuizScore,
  completeModule,
  getSkillOverviewEnhanced,
  updateLearningProgress,
  getSkillAnalytics,
  generateTopicQuiz,

  // Quiz history (QuizAttempt-backed)
  getTopicQuizHistory,
  getQuizAttemptDetail,
};
