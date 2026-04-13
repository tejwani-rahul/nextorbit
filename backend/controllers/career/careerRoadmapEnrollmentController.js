const CareerRoadmapEnrollment = require('../../models/CareerRoadmapEnrollment');
const CareerRoadmap = require('../../models/CareerRoadmap');

/**
 * Roadmap Enrollment Controller
 * Handles user progress tracking and enrollment management
 * 
 * Responsibility: "Which user is doing which roadmap?"
 * Models: CareerRoadmapEnrollment (user progress), CareerRoadmap (blueprint lookup)
 * Features: Progress tracking, enrollment CRUD, completion status
 */

/**
 * POST /api/roadmap/enroll
 * Enroll user in a roadmap blueprint
 */
exports.enrollUser = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    const { roadmapHash, careerName } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!roadmapHash || !careerName) {
      return res.status(400).json({ error: 'Roadmap hash and career name are required' });
    }

    // Verify blueprint exists
    const blueprint = await CareerRoadmap.findOne({ requestHash: roadmapHash });
    if (!blueprint) {
      return res.status(404).json({ error: 'Roadmap blueprint not found' });
    }

    // Check if user already has an active enrollment for this blueprint
    let enrollment = await CareerRoadmapEnrollment.findOne({
      userId,
      roadmapHash,
      status: 'active'
    });

    if (enrollment) {
      // Update last accessed
      enrollment.lastAccessedAt = Date.now();
      await enrollment.save();

      console.log(`♻️ [Enrollment] Reactivated existing enrollment for user ${userId.substring(0, 8)}`);
    } else {
      // Create new enrollment
      enrollment = await CareerRoadmapEnrollment.create({
        userId,
        roadmapHash,
        careerName: careerName.trim(),
        status: 'active',
        progress: 0,
        completedTopicIds: [],
        startedAt: Date.now(),
        lastAccessedAt: Date.now()
      });

      console.log(`📝 [Enrollment] Created for user ${userId.substring(0, 8)} - ${careerName}`);
    }

    res.json({
      success: true,
      enrollment: {
        enrollmentId: enrollment._id,
        status: enrollment.status,
        progress: enrollment.progress,
        completedTopics: enrollment.completedTopicIds,
        startedAt: enrollment.startedAt,
        lastAccessedAt: enrollment.lastAccessedAt,
        roadmapData: blueprint.roadmapData
      }
    });

  } catch (error) {
    console.error('❌ [Enrollment] Error:', error);
    res.status(500).json({
      error: 'Failed to enroll user',
      details: error.message
    });
  }
};

/**
 * GET /api/roadmap/user
 * Get user's most recent enrollment with roadmap content
 */
exports.getUserRoadmap = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Find most recent active enrollment
    const enrollment = await CareerRoadmapEnrollment.findOne({
      userId,
      status: 'active'
    })
      .sort({ lastAccessedAt: -1 })
      .limit(1);

    if (!enrollment) {
      return res.json({ success: true, roadmap: null });
    }

    // Fetch the blueprint
    const blueprint = await CareerRoadmap.findOne({
      requestHash: enrollment.roadmapHash
    });

    if (!blueprint) {
      console.error(`❌ Blueprint not found for hash: ${enrollment.roadmapHash}`);
      return res.status(404).json({ error: 'Roadmap blueprint not found' });
    }

    res.json({
      success: true,
      roadmap: {
        enrollmentId: enrollment._id,
        careerName: enrollment.careerName,
        status: enrollment.status,
        progress: enrollment.progress,
        completedTopics: enrollment.completedTopicIds,
        roadmapData: blueprint.roadmapData,
        selectedTools: blueprint.selectedTools,
        startedAt: enrollment.startedAt,
        lastAccessedAt: enrollment.lastAccessedAt
      }
    });

  } catch (error) {
    console.error('❌ [Roadmap] Get error:', error);
    res.status(500).json({
      error: 'Failed to fetch roadmap',
      details: error.message
    });
  }
};

/**
 * GET /api/roadmap/user/all
 * Get all enrollments for the user with blueprint data
 */
exports.getAllUserRoadmaps = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Get all enrollments
    const enrollments = await CareerRoadmapEnrollment.find({ userId })
      .sort({ lastAccessedAt: -1 })
      .select('roadmapHash careerName status progress completedUnits completedTopicIds startedAt lastAccessedAt completedAt');

    // Fetch blueprints for each enrollment
    const roadmaps = await Promise.all(
      enrollments.map(async (enrollment) => {
        const blueprint = await CareerRoadmap.findOne({
          requestHash: enrollment.roadmapHash
        }).select('selectedTools roadmapData usageCount');

        if (!blueprint) {
          console.warn(`⚠️ Blueprint missing for enrollment ${enrollment._id}`);
          return null;
        }

        return {
          enrollmentId: enrollment._id,
          careerName: enrollment.careerName,
          selectedTools: blueprint.selectedTools,
          roadmapData: blueprint.roadmapData,
          status: enrollment.status,
          progress: enrollment.progress,
          completedUnits: enrollment.completedUnits || [],
          completedTopics: enrollment.completedTopicIds,
          startedAt: enrollment.startedAt,
          lastAccessedAt: enrollment.lastAccessedAt,
          completedAt: enrollment.completedAt,
          usedBy: blueprint.usageCount // Show popularity // Show popularity
        };
      })
    );

    // Filter out null entries (missing blueprints)
    const validRoadmaps = roadmaps.filter(r => r !== null);

    res.json({
      success: true,
      roadmaps: validRoadmaps
    });

  } catch (error) {
    console.error('❌ [Roadmap] Get all error:', error);
    res.status(500).json({
      error: 'Failed to fetch roadmaps',
      details: error.message
    });
  }
};

/**
 * DELETE /api/roadmap/enrollment/:id
 * Delete a user's enrollment (not the blueprint)
 */
exports.deleteEnrollment = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    const { id } = req.params; // This is enrollmentId

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Find the enrollment
    const enrollment = await CareerRoadmapEnrollment.findOne({ _id: id, userId });

    if (!enrollment) {
      return res.status(404).json({ error: 'Enrollment not found' });
    }

    // Delete the enrollment (blueprint remains for other users)
    await CareerRoadmapEnrollment.deleteOne({ _id: id, userId });
    console.log(`🗑️ [Enrollment] Deleted enrollment ${id} for user ${userId.substring(0, 8)}`);

    res.json({
      success: true,
      message: 'Enrollment deleted successfully'
    });

  } catch (error) {
    console.error('❌ [Roadmap] Delete error:', error);
    res.status(500).json({
      error: 'Failed to delete enrollment',
      details: error.message
    });
  }
};

/**
 * PATCH /api/roadmap/enrollment/:id/progress
 * Update user's progress on a roadmap (supports both topic and unit level)
 */
exports.updateProgress = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    const { id } = req.params;
    const { completedTopicIds, progress, unitId, isCompleted, resetAll, removeUnitIds } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const enrollment = await CareerRoadmapEnrollment.findOne({ _id: id, userId });

    if (!enrollment) {
      return res.status(404).json({ error: 'Enrollment not found' });
    }

    // Handle full progress reset
    if (resetAll) {
      enrollment.completedUnits = [];
      enrollment.completedTopicIds = [];
      enrollment.progress = 0;
      enrollment.status = 'active';
      enrollment.completedAt = null;
      enrollment.lastAccessedAt = Date.now();
      await enrollment.save();

      console.log(`🔄 [Progress] Full reset for enrollment ${id}`);

      return res.json({
        success: true,
        data: {
          enrollmentId: enrollment._id,
          status: enrollment.status,
          progress: enrollment.progress,
          completedTopics: [],
          completedUnits: [],
          completedAt: null
        }
      });
    }
    
    // Handle bulk unit removal (e.g. resetting a specific domain)
    if (Array.isArray(removeUnitIds)) {
        if (enrollment.completedUnits) {
           enrollment.completedUnits = enrollment.completedUnits.filter(u => !removeUnitIds.includes(u));
        }
        
        // Recalculate global percentage
        const blueprint = await CareerRoadmap.findOne({ requestHash: enrollment.roadmapHash });
        if (blueprint?.roadmapData?.domains) {
          let totalUnits = 0;
          blueprint.roadmapData.domains.forEach(domain => {
            domain.topics.forEach(topic => {
              totalUnits += topic.units?.length || 0;
            });
          });
          if (totalUnits > 0) {
            enrollment.progress = Math.round((enrollment.completedUnits.length / totalUnits) * 100);
          }
        }
    }

    // Handle unit-level progress updates
    if (unitId !== undefined) {
      // Initialize completedUnits array if it doesn't exist
      if (!enrollment.completedUnits) {
        enrollment.completedUnits = [];
      }

      if (isCompleted) {
        // Add unit to completed list (if not already there)
        if (!enrollment.completedUnits.includes(unitId)) {
          enrollment.completedUnits.push(unitId);
          console.log(`✅ [Progress] Unit completed: ${unitId}`);
        }
      } else {
        // Remove unit from completed list
        enrollment.completedUnits = enrollment.completedUnits.filter(u => u !== unitId);
        console.log(`↩️ [Progress] Unit uncompleted: ${unitId}`);
      }

      // Calculate progress percentage based on total units in blueprint
      const blueprint = await CareerRoadmap.findOne({ requestHash: enrollment.roadmapHash });
      if (blueprint?.roadmapData?.domains) {
        let totalUnits = 0;
        blueprint.roadmapData.domains.forEach(domain => {
          domain.topics.forEach(topic => {
            totalUnits += topic.units?.length || 0;
          });
        });

        if (totalUnits > 0) {
          enrollment.progress = Math.round((enrollment.completedUnits.length / totalUnits) * 100);
        }
      }
    }

    // Handle legacy topic-level updates
    if (completedTopicIds !== undefined) {
      enrollment.completedTopicIds = completedTopicIds;
    }

    // Handle explicit progress override
    if (progress !== undefined && unitId === undefined) {
      enrollment.progress = Math.min(100, Math.max(0, progress));
    }

    // Update completion status
    if (enrollment.progress >= 100) {
      enrollment.status = 'completed';
      enrollment.completedAt = Date.now();
    } else if (enrollment.status === 'completed') {
      // Reset if uncompleting units
      enrollment.status = 'active';
      enrollment.completedAt = null;
    }

    enrollment.lastAccessedAt = Date.now();
    await enrollment.save();

    res.json({
      success: true,
      data: {
        enrollmentId: enrollment._id,
        status: enrollment.status,
        progress: enrollment.progress,
        completedTopics: enrollment.completedTopicIds,
        completedUnits: enrollment.completedUnits,
        completedAt: enrollment.completedAt
      }
    });

  } catch (error) {
    console.error('❌ [Progress Update] Error:', error);
    res.status(500).json({
      error: 'Failed to update progress',
      details: error.message
    });
  }
};

/**
 * GET /api/roadmap/enrollment/:id
 * Get enrollment by ID with progress data
 */
exports.getEnrollmentById = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const enrollment = await CareerRoadmapEnrollment.findOne({ _id: id, userId });

    if (!enrollment) {
      return res.status(404).json({ error: 'Enrollment not found' });
    }

    // Fetch the blueprint for complete data
    const blueprint = await CareerRoadmap.findOne({ requestHash: enrollment.roadmapHash });

    res.json({
      success: true,
      data: {
        enrollmentId: enrollment._id,
        careerName: enrollment.careerName,
        status: enrollment.status,
        progress: {
          percentage: enrollment.progress,
          completedTopics: enrollment.completedTopicIds || [],
          completedUnits: enrollment.completedUnits || []
        },
        roadmapData: blueprint?.roadmapData,
        startedAt: enrollment.startedAt,
        lastAccessedAt: enrollment.lastAccessedAt,
        completedAt: enrollment.completedAt
      }
    });

  } catch (error) {
    console.error('❌ [Get Enrollment] Error:', error);
    res.status(500).json({
      error: 'Failed to fetch enrollment',
      details: error.message
    });
  }
};

module.exports = {
  enrollUser: exports.enrollUser,
  getUserRoadmap: exports.getUserRoadmap,
  getAllUserRoadmaps: exports.getAllUserRoadmaps,
  deleteEnrollment: exports.deleteEnrollment,
  updateProgress: exports.updateProgress,
  getEnrollmentById: exports.getEnrollmentById
};
