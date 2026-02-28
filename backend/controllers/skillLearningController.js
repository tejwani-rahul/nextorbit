const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const User = require('../models/User');
const { analyzeSkill, saveGeneratedSkill, enrollUserInSkill } = require('../services/skillLearningService');
const { semanticSkillSearch } = require('../services/skillSemanticSearchService');
const { enrichSkillWithResources, getTopicWithResources } = require('../services/skillResourceService');
const { enrichModuleContent } = require('../services/contentGeneratorService');
const { 
  processSkillChatMessage, 
  getSkillOverview, 
  explainTopic,
  getChatSessionSummary 
} = require('../services/skillChatService');
const { 
  skillAnalysisRequestSchema, 
  skillEnrollmentRequestSchema 
} = require('../schemas/skillLearningSchema');

/**
 * Skill Learning Controller
 * 
 * Handles all skill learning module operations:
 * - Skill analysis and generation (semantic search + multi-LLM)
 * - Enrollment management
 * - Progress tracking
 * - Content enrichment (on-demand topic expansion)
 * - Resource integration (YouTube, docs, tutorials)
 * - AI chat integration
 * - Certificate generation integration
 * 
 * Follows existing NextOrbit controller patterns and integrates with
 * all existing services (LLM, embedding, semantic search, etc.)
 */

// ─── Core Skill Analysis & Generation ─────────────────

/**
 * Analyze skill request - check if exists or generate new
 * @route POST /api/skills/analyze
 * @access Private
 */
const analyzeSkillRequest = async (req, res) => {
  try {
    console.log(`🔍 [Skill Controller] Analyze request from user ${req.user._id}`);
    
    // Validate request
    const validatedInput = skillAnalysisRequestSchema.parse(req.body);
    const { skillName, similarityThreshold, forceNew, targetLevel, timeConstraint } = validatedInput;
    
    // Perform skill analysis
    const analysis = await analyzeSkill(skillName, {
      similarityThreshold,
      forceNew,
      targetLevel,
      timeConstraint
    });
    
    res.json({
      success: true,
      data: analysis,
      message: `Skill analysis complete: ${analysis.status.toLowerCase()}`
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Analyze failed:', error);
    
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid request data',
        errors: error.errors
      });
    }
    
    res.status(500).json({
      success: false,
      message: error.message || 'Skill analysis failed'
    });
  }
};

/**
 * Create new skill from generated content
 * @route POST /api/skills/create-generated
 * @access Private
 */
const createGeneratedSkill = async (req, res) => {
  try {
    console.log(`🏗️ [Skill Controller] Create generated skill from user ${req.user._id}`);
    
    const { skillData, generationMetadata } = req.body;
    
    if (!skillData) {
      return res.status(400).json({
        success: false,
        message: 'Skill data is required'
      });
    }
    
    // Save generated skill
    const savedSkill = await saveGeneratedSkill(skillData, {
      ...generationMetadata,
      createdBy: req.user._id,
      generationRequestedBy: req.user._id
    });
    
    // Enrich with resources in background
    enrichSkillWithResources(savedSkill._id).catch(error => {
      console.error('Background resource enrichment failed:', error);
    });
    
    res.status(201).json({
      success: true,
      data: savedSkill,
      message: 'Skill created successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Create generated skill failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create skill'
    });
  }
};

/**
 * Search for existing skills
 * @route POST /api/skills/search
 * @access Private
 */
const searchSkills = async (req, res) => {
  try {
    const { query, threshold = 0.75 } = req.body;
    
    if (!query) {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }
    
    console.log(`🔍 [Skill Controller] Searching for: "${query}"`);
    
    const searchResult = await semanticSkillSearch(query, threshold);
    
    res.json({
      success: true,
      data: searchResult,
      message: `Search complete: ${searchResult.status.toLowerCase()}`
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Search failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Search failed'
    });
  }
};

// ─── Enhanced Enrollment Management ───────────────────

/**
 * Enroll in a skill (new LLM-generated or existing)
 * @route POST /api/skills/:id/enroll-enhanced  
 * @access Private
 */
const enrollInSkillEnhanced = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const userId = req.user._id;
    
    console.log(`📝 [Skill Controller] Enhanced enrollment: user ${userId} → skill ${skillId}`);
    
    // Validate enrollment request
    const validatedInput = skillEnrollmentRequestSchema.parse({
      skillId,
      ...req.body
    });
    
    // Enroll user
    const enrollmentResult = await enrollUserInSkill(userId, skillId, validatedInput);
    
    // Populate skill data for response
    await enrollmentResult.enrollment.populate('skillId');
    
    res.status(enrollmentResult.isNew ? 201 : 200).json({
      success: true,
      data: enrollmentResult.enrollment,
      message: enrollmentResult.isNew ? 'Successfully enrolled' : 'Already enrolled',
      isNew: enrollmentResult.isNew
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Enhanced enrollment failed:', error);
    
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid enrollment data',
        errors: error.errors
      });
    }
    
    res.status(500).json({
      success: false,
      message: error.message || 'Enrollment failed'
    });
  }
};

/**
 * Get detailed skill with progress for user
 * @route GET /api/skills/:id/detailed
 * @access Private
 */
const getDetailedSkill = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const userId = req.user._id;
    
    console.log(`📖 [Skill Controller] Getting detailed skill ${skillId} for user ${userId}`);
    
    // Get skill
    const skill = await Skill.findById(skillId);
    if (!skill) {
      return res.status(404).json({
        success: false,
        message: 'Skill not found'
      });
    }
    
    // Get user's enrollment/progress
    const enrollment = await SkillEnrollment.findOne({ userId, skillId }).populate('skillId');
    
    // Get skill overview
    const userLevel = enrollment?.currentLevel || 'beginner';
    const overview = await getSkillOverview(skillId, userLevel);
    
    // Calculate progress statistics
    let progressStats = {
      overallProgress: 0,
      levelsUnlocked: ['beginner'],
      completedModules: 0,
      totalModules: 0,
      timeSpent: 0,
      canAccessAdvanced: false
    };
    
    if (enrollment) {
      progressStats = {
        overallProgress: enrollment.overallProgress || 0,
        levelsUnlocked: Object.keys(enrollment.levels).filter(level => 
          enrollment.isLevelUnlocked(level)
        ),
        completedModules: Object.values(enrollment.levels).filter(l => l.completed).length,
        totalModules: 3, // beginner, intermediate, advanced
        timeSpent: 0, // TODO: Calculate actual time once tracking is implemented
        canAccessAdvanced: enrollment.isLevelUnlocked('advanced')
      };
    }
    
    res.json({
      success: true,
      data: {
        skill,
        enrollment,
        overview: overview.overview,
        progressStats,
        isEnrolled: !!enrollment
      },
      message: 'Skill details retrieved successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Get detailed skill failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to get skill details'
    });
  }
};

// ─── Content Enrichment & Resource Integration ────────

/**
 * Get enriched topic content with resources
 * @route GET /api/skills/:skillId/topics/:topicId/enriched
 * @access Private
 */  
const getEnrichedTopic = async (req, res) => {
  try {
    const { skillId, topicId } = req.params;
    const { forceRefresh = false } = req.query;
    
    console.log(`📚 [Skill Controller] Getting enriched topic ${topicId} from skill ${skillId}`);
    
    // Get topic with resources
    const enrichedTopic = await getTopicWithResources(skillId, topicId);
    
    // Check if topic needs content enrichment
    if (!enrichedTopic.isEnriched || forceRefresh) {
      console.log(`   Enriching topic content...`);
      
      try {
        // Use existing content generator service
        const skill = await Skill.findById(skillId);
        const enrichedUnits = await enrichModuleContent(
          skillId,
          'skill-learning', // domain ID
          topicId,
          enrichedTopic.title,
          [{ title: enrichedTopic.title, description: enrichedTopic.description }]
        );
        
        // Merge enriched content
        if (enrichedUnits && enrichedUnits.length > 0) {
          const enrichedUnit = enrichedUnits[0];
          enrichedTopic.description = enrichedUnit.description || enrichedTopic.description;
          enrichedTopic.keyTakeaways = enrichedUnit.keyTakeaways || [];
          enrichedTopic.exampleCode = enrichedUnit.exampleCode || null;
          enrichedTopic.isEnriched = true;
        }
        
      } catch (enrichError) {
        console.warn('Content enrichment failed, using base topic:', enrichError.message);
      }
    }
    
    res.json({
      success: true,
      data: enrichedTopic,
      message: 'Enriched topic retrieved successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Get enriched topic failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to get enriched topic'
    });
  }
};

/**
 * Enrich entire skill with resources
 * @route POST /api/skills/:id/enrich-resources
 * @access Private (Admin or skill owner)
 */
const enrichSkillResources = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    
    console.log(`🔄 [Skill Controller] Starting resource enrichment for skill ${skillId}`);
    
    const enrichmentResult = await enrichSkillWithResources(skillId);
    
    res.json({
      success: true,
      data: enrichmentResult,
      message: `Enrichment complete: ${enrichmentResult.resourcesAdded} resources added to ${enrichmentResult.topicsProcessed} topics`
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Resource enrichment failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Resource enrichment failed'
    });
  }
};

// ─── AI Chat Integration ──────────────────────────────

/**
 * Process skill chat message
 * @route POST /api/skills/:id/chat
 * @access Private
 */
const skillChat = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const userId = req.user._id;
    const { message, moduleId, topicId, userLevel } = req.body;
    
    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'Message is required'
      });
    }
    
    console.log(`💬 [Skill Controller] Processing chat for skill ${skillId}, user ${userId}`);
    
    const chatResult = await processSkillChatMessage(userId, skillId, message, {
      moduleId,
      topicId,
      userLevel
    });
    
    res.json({
      success: true,
      data: chatResult,
      message: 'Chat response generated successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Skill chat failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Chat processing failed'
    });
  }
};

/**
 * Get topic explanation with customizable depth
 * @route POST /api/skills/:skillId/topics/:topicId/explain
 * @access Private
 */
const explainSkillTopic = async (req, res) => {
  try {
    const { skillId, topicId } = req.params;
    const { userLevel = 'beginner', explanationStyle = 'comprehensive' } = req.body;
    
    console.log(`🎯 [Skill Controller] Explaining topic ${topicId} for skill ${skillId}`);
    
    const explanation = await explainTopic(skillId, topicId, userLevel, explanationStyle);
    
    res.json({
      success: true,
      data: explanation,
      message: 'Topic explanation generated successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Topic explanation failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Topic explanation failed'
    });
  }
};

/**
 * Get skill overview with AI guidance
 * @route GET /api/skills/:id/overview
 * @access Private
 */
const getSkillOverviewEnhanced = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const { userLevel = 'beginner' } = req.query;
    const userId = req.user._id;
    
    console.log(`📋 [Skill Controller] Getting overview for skill ${skillId}`);
    
    const overview = await getSkillOverview(skillId, userLevel);
    
    // Get user's chat session summary for context
    const chatSummary = await getChatSessionSummary(userId, skillId);
    
    res.json({
      success: true,
      data: {
        ...overview,
        chatSummary
      },
      message: 'Skill overview retrieved successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Get skill overview failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to get skill overview'
    });
  }
};

// ─── Progress Tracking & Analytics ─────────────────────

/**
 * Update learning progress with enhanced tracking
 * @route POST /api/skills/:skillId/progress/update
 * @access Private
 */
const updateLearningProgress = async (req, res) => {
  try {
    const { skillId } = req.params;
    const userId = req.user._id;
    const { 
      level, 
      topicId, 
      moduleId, 
      completed, 
      timeSpent = 0, 
      notes = null 
    } = req.body;
    
    console.log(`📊 [Skill Controller] Updating progress: user ${userId}, skill ${skillId}`);
    
    // Find enrollment
    const enrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Not enrolled in this skill'
      });
    }
    
    // Update topic progress
    if (topicId && level) {
      const levelProgress = enrollment.progress[level] || [];
      const existingProgress = levelProgress.find(p => p.topicId === topicId);
      
      if (existingProgress) {
        existingProgress.completed = completed;
        if (completed) {
          existingProgress.completedAt = new Date();
        }
      } else {
        levelProgress.push({
          topicId,
          completed,
          completedAt: completed ? new Date() : null
        });
        enrollment.progress[level] = levelProgress;
      }
    }
    
    // Update last accessed time
    enrollment.lastAccessedAt = new Date();
    
    // Check if level should be marked complete
    if (level && completed) {
      const skill = await Skill.findById(skillId);
      const levelData = skill.levels?.find(l => l.level === level) || 
                       skill.roadmap?.find(l => l.name === level);
      
      if (levelData) {
        const levelTopics = levelData.topics || [];
        const completedTopicsCount = enrollment.progress[level].filter(p => p.completed).length;
        
        // If all topics completed, mark level as complete
        if (completedTopicsCount >= levelTopics.length && levelTopics.length > 0) {
          enrollment.levels[level].completed = true;
          enrollment.levels[level].completedAt = new Date();
          
          console.log(`   🎉 Level "${level}" completed!`);
        }
      }
    }
    
    await enrollment.save();
    
    // Calculate updated progress stats
    const progressStats = {
      overallProgress: enrollment.overallProgress,
      levelProgress: {
        beginner: enrollment.getLevelProgress('beginner'),
        intermediate: enrollment.getLevelProgress('intermediate'),
        advanced: enrollment.getLevelProgress('advanced')
      },
      completedLevels: Object.keys(enrollment.levels).filter(level => 
        enrollment.levels[level].completed
      )
    };
    
    res.json({
      success: true,
      data: {
        enrollment,
        progressStats
      },
      message: 'Progress updated successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Update progress failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update progress'
    });
  }
};

/**
 * Get comprehensive learning analytics
 * @route GET /api/skills/:id/analytics
 * @access Private
 */
const getSkillAnalytics = async (req, res) => {
  try {
    const { id: skillId } = req.params;
    const userId = req.user._id;
    
    console.log(`📈 [Skill Controller] Getting analytics for skill ${skillId}, user ${userId}`);
    
    // Get enrollment and skill data
    const [enrollment, skill] = await Promise.all([
      SkillEnrollment.findOne({ userId, skillId }).populate('skillId'),
      Skill.findById(skillId)
    ]);
    
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Not enrolled in this skill'
      });
    }
    
    // Calculate detailed analytics
    const analytics = {
      enrollment: {
        enrolledAt: enrollment.createdAt,
        lastAccessed: enrollment.lastAccessedAt,
        currentLevel: enrollment.currentLevel,
        totalTimeSpent: 0 // TODO: Implement time tracking
      },
      progress: {
        overall: enrollment.overallProgress,
        byLevel: {
          beginner: {
            progress: enrollment.getLevelProgress('beginner'),
            enrolled: enrollment.levels.beginner.enrolled,
            completed: enrollment.levels.beginner.completed,
            completedAt: enrollment.levels.beginner.completedAt
          },
          intermediate: {
            progress: enrollment.getLevelProgress('intermediate'),
            enrolled: enrollment.levels.intermediate.enrolled,
            completed: enrollment.levels.intermediate.completed,
            completedAt: enrollment.levels.intermediate.completedAt
          },
          advanced: {
            progress: enrollment.getLevelProgress('advanced'),
            enrolled: enrollment.levels.advanced.enrolled,
            completed: enrollment.levels.advanced.completed,  
            completedAt: enrollment.levels.advanced.completedAt
          }
        }
      },
      chatActivity: await getChatSessionSummary(userId, skillId, 30), // Last 30 days
      milestones: {
        firstTopicCompleted: null,
        firstLevelCompleted: null,
        allLevelsCompleted: null,
        certificateEligible: false
      },
      estimatedTime: {
        total: skill.totalEstimatedTime,
        remaining: calculateRemainingTime(skill, enrollment)
      }
    };
    
    // Find milestones
    const completedLevels = Object.entries(enrollment.levels)
      .filter(([level, data]) => data.completed)
      .map(([level, data]) => ({ level, completedAt: data.completedAt }))
      .sort((a, b) => new Date(a.completedAt) - new Date(b.completedAt));
    
    if (completedLevels.length > 0) {
      analytics.milestones.firstLevelCompleted = completedLevels[0];
      
      if (completedLevels.length === 3) {
        analytics.milestones.allLevelsCompleted = completedLevels[2];
        analytics.milestones.certificateEligible = true;
      }
    }
    
    res.json({
      success: true,
      data: analytics,
      message: 'Analytics retrieved successfully'
    });
    
  } catch (error) {
    console.error('❌ [Skill Controller] Get analytics failed:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to get analytics'
    });
  }
};

// ─── Helper Functions ──────────────────────────────────

/**
 * Calculate remaining time based on progress
 */
const calculateRemainingTime = (skill, enrollment) => {
  if (!skill.totalEstimatedTime) {
    return { hours: 0, minutes: 0 };
  }
  
  const totalHours = skill.totalEstimatedTime.hours;
  const overallProgress = enrollment.overallProgress || 0;
  const remainingHours = Math.max(0, totalHours * (100 - overallProgress) / 100);
  
  return {
    hours: Math.floor(remainingHours),
    minutes: Math.round((remainingHours % 1) * 60)
  };
};

module.exports = {
  // Core skill analysis & generation
  analyzeSkillRequest,
  createGeneratedSkill,
  searchSkills,
  
  // Enhanced enrollment management
  enrollInSkillEnhanced,
  getDetailedSkill,
  
  // Content enrichment & resources
  getEnrichedTopic,
  enrichSkillResources,
  
  // AI chat integration  
  skillChat,
  explainSkillTopic,
  getSkillOverviewEnhanced,
  
  // Progress tracking & analytics
  updateLearningProgress,
  getSkillAnalytics
};