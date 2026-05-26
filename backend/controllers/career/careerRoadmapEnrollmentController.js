const CareerRoadmapEnrollment = require('../../models/CareerRoadmapEnrollment');
const CareerRoadmap = require('../../models/CareerRoadmap');
const Report = require('../../models/Report');
const User = require('../../models/User');
const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

const REPORT_LOGO_PATH = path.resolve(__dirname, '../../../frontend/public/NextOrbit-Logo.png');

const toSafeFilename = (text) =>
  String(text || 'career')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'career';

const formatDate = (value) => {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

const buildCompletionSnapshot = (roadmapData, enrollment) => {
  const completedUnits = new Set((enrollment.completedUnits || []).map(String));
  const completedTopicIds = new Set((enrollment.completedTopicIds || []).map(String));
  const domains = roadmapData?.domains || [];

  const domainLabels = [];
  const completedModules = [];
  let totalUnits = 0;
  let completedUnitsCount = 0;

  domains.forEach((domain) => {
    const domainLabel = domain.category || domain.tool || domain.name;
    if (domainLabel && !domainLabels.includes(domainLabel)) {
      domainLabels.push(domainLabel);
    }

    (domain.topics || []).forEach((topic) => {
      const units = topic.units || [];
      const completedInTopic = units.filter((unit) => completedUnits.has(String(unit.id))).length;
      const topicCompleted = units.length > 0
        ? completedInTopic === units.length
        : completedTopicIds.has(String(topic.id));

      totalUnits += units.length;
      completedUnitsCount += completedInTopic;

      if (topicCompleted) {
        const moduleName = topic.moduleTitle || topic.name || 'Core Module';
        if (!completedModules.includes(moduleName)) {
          completedModules.push(moduleName);
        }
      }
    });
  });

  const visibleDomains = domainLabels.slice(0, 3).join(' | ') || 'Career Roadmap';
  const visibleModules = completedModules.slice(0, 6);

  return {
    domainLabel: visibleDomains,
    completedModules: visibleModules,
    completedUnits: completedUnitsCount,
    totalUnits
  };
};

const calculateRoadmapProgress = (blueprint, enrollment) => {
  const completedUnits = new Set((enrollment.completedUnits || []).map(String));
  const completedTopicIds = new Set((enrollment.completedTopicIds || []).map(String));
  const domains = blueprint?.roadmapData?.domains || [];

  let totalUnits = 0;
  let completedUnitsCount = 0;

  domains.forEach((domain) => {
    (domain.topics || []).forEach((topic) => {
      const units = topic.units || [];
      totalUnits += units.length;

      if (units.length === 0) return;

      if (completedTopicIds.has(String(topic.id))) {
        completedUnitsCount += units.length;
        return;
      }

      units.forEach((unit) => {
        if (unit?.id != null && completedUnits.has(String(unit.id))) {
          completedUnitsCount += 1;
        }
      });
    });
  });

  const percentage = totalUnits > 0
    ? (completedUnitsCount >= totalUnits
      ? 100
      : Math.floor((completedUnitsCount / totalUnits) * 100))
    : 0;

  return { totalUnits, completedUnitsCount, percentage };
};

const buildSelectedDomainLabel = (blueprint) => {
  const selectedCategories = Object.entries(blueprint?.selectedTools || {})
    .filter(([, tools]) => Array.isArray(tools) && tools.length > 0)
    .map(([category]) => String(category).trim())
    .filter(Boolean)
    .map((category) => category.charAt(0).toUpperCase() + category.slice(1));

  if (selectedCategories.length > 0) {
    const limited = selectedCategories.slice(0, 3);
    const remainder = selectedCategories.length - limited.length;
    return remainder > 0 ? `${limited.join(' | ')} +${remainder} more` : limited.join(' | ');
  }

  const roadmapCategories = Array.from(new Set(
    (blueprint?.roadmapData?.domains || [])
      .map((domain) => domain.category || domain.tool || domain.name)
      .filter(Boolean)
      .map((name) => String(name).trim())
  ));

  if (roadmapCategories.length > 0) {
    const limited = roadmapCategories.slice(0, 3);
    const remainder = roadmapCategories.length - limited.length;
    return remainder > 0 ? `${limited.join(' | ')} +${remainder} more` : limited.join(' | ');
  }

  return 'Career Roadmap';
};

const buildSelectedSkillsLabel = (blueprint) => {
  const selectedSkills = Array.from(new Set(
    Object.values(blueprint?.selectedTools || {})
      .flatMap((tools) => (Array.isArray(tools) ? tools : []))
      .map((tool) => String(tool).trim())
      .filter(Boolean)
  ));

  if (selectedSkills.length === 0) {
    return 'All selected roadmap skills';
  }

  const limited = selectedSkills.slice(0, 6);
  const remainder = selectedSkills.length - limited.length;
  return remainder > 0 ? `${limited.join(', ')} +${remainder} more` : limited.join(', ');
};

const buildReportSummary = ({ enrollment, snapshot, selectedDomainLabel, completedSkillsText }) => {
  const completedUnits = Number(snapshot?.completedUnits || 0);
  const totalUnits = Number(snapshot?.totalUnits || 0);
  const moduleCount = Array.isArray(snapshot?.completedModules)
    ? snapshot.completedModules.length
    : 0;
  const domainLabel = selectedDomainLabel || snapshot?.domainLabel || 'Career Roadmap';
  const skillsLabel = completedSkillsText || 'Selected roadmap skills';

  return `Completed ${completedUnits}/${totalUnits} units across ${moduleCount} modules in ${domainLabel}. Skills focus: ${skillsLabel}. Status: ${enrollment?.status || 'completed'}.`;
};

const getFrontendBaseUrl = () => {
  if (process.env.FRONTEND_URL) {
    return process.env.FRONTEND_URL.replace(/\/$/, '');
  }

  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  }

  return 'http://localhost:5173';
};

const drawCertificateHeader = (doc) => {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const outerX = 36;
  const outerY = 36;
  const outerW = pageWidth - 72;
  const outerH = pageHeight - 72;
  const innerX = outerX + 12;
  const innerY = outerY + 12;
  const innerW = outerW - 24;
  const innerH = outerH - 24;
  const centerX = pageWidth / 2;
  const logoY = innerY + 8;
  const nameY = innerY + 54;
  const titleY = innerY + 82;
  const dividerY = innerY + 114;

  doc
    .roundedRect(outerX, outerY, outerW, outerH, 10)
    .lineWidth(0.9)
    .strokeColor('#94a3b8')
    .stroke();

  doc
    .roundedRect(innerX, innerY, innerW, innerH, 8)
    .lineWidth(0.6)
    .strokeColor('#e2e8f0')
    .stroke();

  if (fs.existsSync(REPORT_LOGO_PATH)) {
    doc.image(REPORT_LOGO_PATH, centerX - 58, logoY, { fit: [116, 40], align: 'center' });
  }

  doc
    .font('Helvetica-Bold')
    .fontSize(17)
    .fillColor('#0f172a')
    .text('NextOrbit', 0, nameY, { align: 'center', width: pageWidth });

  doc
    .font('Times-Bold')
    .fontSize(18)
    .fillColor('#1f2937')
    .text('Career Roadmap Completion Report', 0, titleY, { align: 'center', width: pageWidth });

  doc
    .moveTo(innerX + 96, dividerY)
    .lineTo(centerX - 16, dividerY)
    .lineWidth(0.8)
    .strokeColor('#cbd5e1')
    .stroke();

  doc
    .moveTo(centerX + 16, dividerY)
    .lineTo(innerX + innerW - 96, dividerY)
    .lineWidth(0.8)
    .strokeColor('#cbd5e1')
    .stroke();

  doc.save();
  doc.translate(centerX, dividerY);
  doc.rotate(45);
  doc.rect(-3, -3, 6, 6).lineWidth(0.8).strokeColor('#94a3b8').stroke();
  doc.restore();
};

const drawCertificateFooter = (doc, verificationLink) => {
  const pageWidth = doc.page.width;
  const footerY = doc.page.height - 86;

  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#64748b')
    .text(`Verify at: ${verificationLink}`, 88, footerY - 30, {
      width: pageWidth - 176,
      align: 'center'
    });

  doc
    .moveTo(80, footerY - 12)
    .lineTo(pageWidth - 80, footerY - 12)
    .lineWidth(0.8)
    .strokeColor('#e2e8f0')
    .stroke();

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#475569')
    .text(
      'These skills are not forcibly assigned; the user has voluntarily selected them based on their own interest.',
      88,
      footerY,
      { width: pageWidth - 176, align: 'center' }
    );
};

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
    const userId = req.user?._id;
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

      console.log(`♻️ [Enrollment] Reactivated existing enrollment for user ${userId.toString().substring(0, 8)}`);
    } else {
      // Create new enrollment
      enrollment = await CareerRoadmapEnrollment.create({
        userId,
        roadmapId: blueprint._id,
        roadmapHash,
        careerName: careerName.trim(),
        status: 'active',
        progress: 0,
        completedTopicIds: [],
        startedAt: Date.now(),
        lastAccessedAt: Date.now()
      });

      console.log(`📝 [Enrollment] Created for user ${userId.toString().substring(0, 8)} - ${careerName}`);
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
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Find most recent active enrollment
    // Fetch enrollment with blueprint populated
    const enrollment = await CareerRoadmapEnrollment.findOne({
      userId,
      status: 'active'
    })
      .sort({ lastAccessedAt: -1 })
      .populate('roadmapId')
      .lean();

    if (!enrollment || !enrollment.roadmapId) {
      return res.json({ success: true, roadmap: null });
    }

    const blueprint = enrollment.roadmapId;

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
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Get all enrollments with blueprint populated
    const enrollments = await CareerRoadmapEnrollment.find({ userId })
      .sort({ lastAccessedAt: -1 })
      .populate({
        path: 'roadmapId',
        select: 'selectedTools roadmapData usageCount'
      })
      .lean();

    const roadmaps = enrollments.map((enrollment) => {
      const blueprint = enrollment.roadmapId;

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
        usedBy: blueprint.usageCount
      };
    });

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
    const userId = req.user?._id;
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
    console.log(`🗑️ [Enrollment] Deleted enrollment ${id} for user ${userId.toString().substring(0, 8)}`);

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
    const userId = req.user?._id;
    const { id } = req.params;
    const { completedTopicIds, progress, unitId, isCompleted, resetAll, removeUnitIds } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const enrollment = await CareerRoadmapEnrollment.findOne({ _id: id, userId });

    if (!enrollment) {
      return res.status(404).json({ error: 'Enrollment not found' });
    }

    let shouldRecalculate = false;
    let cachedBlueprint = null;

    const loadBlueprint = async () => {
      if (cachedBlueprint) return cachedBlueprint;

      if (enrollment.roadmapId) {
        cachedBlueprint = await CareerRoadmap.findById(enrollment.roadmapId);
      }

      if (!cachedBlueprint && enrollment.roadmapHash) {
        cachedBlueprint = await CareerRoadmap.findOne({ requestHash: enrollment.roadmapHash });
      }

      return cachedBlueprint;
    };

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

        shouldRecalculate = true;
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

      shouldRecalculate = true;
    }

    // Handle legacy topic-level updates
    if (completedTopicIds !== undefined) {
      enrollment.completedTopicIds = completedTopicIds;
      shouldRecalculate = true;
    }

    // Handle explicit progress override
    if (progress !== undefined && unitId === undefined) {
      enrollment.progress = Math.min(100, Math.max(0, progress));
    }

    if (shouldRecalculate) {
      const blueprint = await loadBlueprint();
      if (blueprint?.roadmapData?.domains) {
        const progressSnapshot = calculateRoadmapProgress(blueprint, enrollment);
        if (progressSnapshot.totalUnits > 0) {
          enrollment.progress = progressSnapshot.percentage;
        }
      }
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
    const userId = req.user?._id;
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

/**
 * GET /api/roadmap/report/verify/:enrollmentId
 * Public verification endpoint for roadmap progress report
 */
exports.verifyProgressReport = async (req, res) => {
  try {
    const { enrollmentId } = req.params;

    const enrollment = await CareerRoadmapEnrollment.findById(enrollmentId);
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        valid: false,
        message: 'Progress report not found. Invalid verification reference.'
      });
    }

    const [blueprint, user] = await Promise.all([
      CareerRoadmap.findById(enrollment.roadmapId),
      User.findById(enrollment.userId).select('fullName')
    ]);

    const selectedDomain = buildSelectedDomainLabel(blueprint || {});
    const selectedSkills = buildSelectedSkillsLabel(blueprint || {});

    // For the full report UI specifically
    const rawDomains = Object.keys(blueprint?.selectedTools || {})
      .filter((k) => Array.isArray(blueprint.selectedTools[k]) && blueprint.selectedTools[k].length > 0)
      .map((k) => String(k).trim())
      .map((k) => k.charAt(0).toUpperCase() + k.slice(1));

    let fullDomains = rawDomains;
    if (fullDomains.length === 0) {
      fullDomains = Array.from(new Set(
        (blueprint?.roadmapData?.domains || [])
          .map((domain) => domain.category || domain.tool || domain.name)
          .filter(Boolean)
          .map((name) => String(name).trim())
      ));
    }

    const fullSkills = blueprint?.selectedTools || {};

    return res.status(200).json({
      success: true,
      valid: true,
      report: {
        enrollmentId: String(enrollment._id),
        userName: user?.fullName || 'NextOrbit Learner',
        careerTitle: enrollment.careerName,
        selectedDomain,
        selectedSkills,
        fullDomains,
        fullSkills,
        progress: enrollment.progress,
        status: enrollment.status,
        completedAt: enrollment.completedAt,
        verifiedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('❌ [Progress Report Verify] Error:', error);
    return res.status(500).json({
      success: false,
      valid: false,
      message: 'Failed to verify progress report.'
    });
  }
};

/**
 * GET /api/roadmap/enrollment/:id/report
 * Generate and download professional progress report PDF for completed roadmap
 */
exports.generateProgressReport = async (req, res) => {
  try {
    const userId = req.user?._id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const [enrollment, user] = await Promise.all([
      CareerRoadmapEnrollment.findOne({ _id: id, userId }),
      User.findById(userId).select('fullName email')
    ]);

    if (!enrollment) {
      return res.status(404).json({ error: 'Enrollment not found' });
    }

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (enrollment.progress < 100) {
      return res.status(400).json({
        error: 'Report can only be generated when roadmap progress reaches 100%'
      });
    }

    const blueprint = await CareerRoadmap.findById(enrollment.roadmapId);
    if (!blueprint) {
      return res.status(404).json({ error: 'Roadmap blueprint not found' });
    }

    const learnerName = user?.fullName || 'NextOrbit Learner';
    const reportDate = formatDate(new Date());
    const completionDate = formatDate(enrollment.completedAt || enrollment.lastAccessedAt || new Date());
    const statusLabel = enrollment.status
      ? enrollment.status.charAt(0).toUpperCase() + enrollment.status.slice(1)
      : 'Completed';

    const snapshot = buildCompletionSnapshot(blueprint.roadmapData, enrollment);
    const selectedDomainLabel = buildSelectedDomainLabel(blueprint);
    const completedSkillsText = buildSelectedSkillsLabel(blueprint);
    const summary = buildReportSummary({
      enrollment,
      snapshot,
      selectedDomainLabel,
      completedSkillsText
    });

    const toolsMap = blueprint?.selectedTools || {};
    const skillCategories = Object.keys(toolsMap).filter(k => Array.isArray(toolsMap[k]) && toolsMap[k].length > 0);

    await Report.findOneAndUpdate(
      { enrollmentId: enrollment._id },
      {
        $set: {
          userId: user._id,
          roadmapId: blueprint._id,
          enrollmentId: enrollment._id,
          summary,
          status: 'generated'
        },
        $setOnInsert: { generatedDate: new Date() }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const verificationLink = `${getFrontendBaseUrl()}/roadmap-reports/verify/${enrollment._id}`;

    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: {
        Title: `NextOrbit Progress Report - ${enrollment.careerName}`,
        Author: 'NextOrbit',
        Subject: 'Career Roadmap Progress Report'
      }
    });

    const filename = `NextOrbit_Progress_Report_${toSafeFilename(enrollment.careerName)}_${String(enrollment._id).slice(-6)}.pdf`;

    const chunks = [];
    const pdfBufferPromise = new Promise((resolve, reject) => {
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    drawCertificateHeader(doc);

    const pageWidth = doc.page.width;
    const contentX = 92;
    const contentW = pageWidth - 184;

    const baseRows = [
      ['Full Name', learnerName],
      ['Career Interest / Title', enrollment.careerName],
      ['Completion Status', statusLabel],
      ['Completion Date', completionDate]
    ];

    const recordBoxY = 200;
    const recordHeaderY = recordBoxY + 18;
    const rowY = recordBoxY + 52;
    const labelW = 150;
    const valueX = contentX + 160;
    const valueW = contentW - 160;
    const rowGap = 12;

    let currentY = rowY;
    baseRows.forEach(([, value]) => {
      doc.font('Helvetica').fontSize(10.5);
      const measuredHeight = doc.heightOfString(String(value || '-'), { width: valueW });
      currentY += Math.max(20, measuredHeight) + rowGap;
    });

    currentY += 15;

    doc.font('Helvetica-Bold').fontSize(11);
    currentY += doc.heightOfString('Completed Skills', { width: contentW }) + 10;

    skillCategories.forEach(category => {
      doc.font('Helvetica-Bold').fontSize(10);
      currentY += doc.heightOfString(category.toUpperCase(), { width: contentW }) + 4;
      
      const skillsLine = (toolsMap[category] || []).join(', ');
      doc.font('Helvetica').fontSize(10);
      currentY += doc.heightOfString(skillsLine, { width: contentW }) + 12;
    });

    const boxHeight = Math.max(300, currentY - recordBoxY + 10);

    doc
      .roundedRect(contentX - 14, recordBoxY, contentW + 28, boxHeight, 10)
      .lineWidth(0.6)
      .strokeColor('#dbe2ea')
      .stroke();

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#0f172a')
      .text('Official Completion Record', contentX, recordHeaderY, { width: contentW, align: 'left' });

    doc
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#475569')
      .text(`Date Issued: ${reportDate}`, contentX, recordHeaderY, { width: contentW, align: 'right' });

    let drawY = rowY;
    baseRows.forEach(([label, value]) => {
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor('#1e293b')
        .text(label, contentX, drawY, { width: labelW });

      const valueText = String(value || '-');
      const valueColor = label === 'Completion Status' ? '#15803d' : '#0f172a';
      doc.font('Helvetica').fontSize(10.5).fillColor(valueColor);
      const ht = doc.heightOfString(valueText, { width: valueW });
      const rh = Math.max(20, ht);

      doc.text(valueText, valueX, drawY, { width: valueW });

      doc
        .moveTo(contentX, drawY + rh + 6)
        .lineTo(contentX + contentW, drawY + rh + 6)
        .lineWidth(0.5)
        .strokeColor('#e5e7eb')
        .stroke();

      drawY += rh + rowGap;
    });

    drawY += 15;

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#1e2a4a')
      .text('Completed Skills', contentX, drawY, { width: contentW });
    drawY += doc.heightOfString('Completed Skills', { width: contentW }) + 10;

    skillCategories.forEach(category => {
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#334155')
        .text(category.toUpperCase(), contentX, drawY, { width: contentW });
      drawY += doc.heightOfString(category.toUpperCase(), { width: contentW }) + 4;
      
      const skillsLine = (toolsMap[category] || []).join(', ');
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#0f172a')
        .text(skillsLine, contentX, drawY, { width: contentW, lineGap: 2 });
      drawY += doc.heightOfString(skillsLine, { width: contentW, lineGap: 2 }) + 12;
    });

    drawCertificateFooter(doc, verificationLink);
    doc.end();

    const pdfBuffer = await pdfBufferPromise;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);

  } catch (error) {
    console.error('❌ [Progress Report] Error:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Failed to generate progress report',
        details: error.message
      });
    }
  }
};

module.exports = {
  enrollUser: exports.enrollUser,
  getUserRoadmap: exports.getUserRoadmap,
  getAllUserRoadmaps: exports.getAllUserRoadmaps,
  deleteEnrollment: exports.deleteEnrollment,
  updateProgress: exports.updateProgress,
  getEnrollmentById: exports.getEnrollmentById,
  generateProgressReport: exports.generateProgressReport,
  verifyProgressReport: exports.verifyProgressReport
};
