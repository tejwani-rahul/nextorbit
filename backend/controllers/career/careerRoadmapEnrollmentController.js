const CareerRoadmapEnrollment = require('../../models/CareerRoadmapEnrollment');
const CareerRoadmap = require('../../models/CareerRoadmap');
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

  doc
    .roundedRect(36, 36, pageWidth - 72, doc.page.height - 72, 10)
    .lineWidth(1.5)
    .strokeColor('#0f172a')
    .stroke();

  doc
    .roundedRect(48, 48, pageWidth - 96, doc.page.height - 96, 8)
    .lineWidth(0.8)
    .strokeColor('#cbd5e1')
    .stroke();

  if (fs.existsSync(REPORT_LOGO_PATH)) {
    doc.image(REPORT_LOGO_PATH, (pageWidth / 2) - 58, 72, { fit: [116, 40], align: 'center' });
  }

  doc
    .font('Helvetica-Bold')
    .fontSize(18)
    .fillColor('#0f172a')
    .text('NextOrbit', 0, 128, { align: 'center', width: pageWidth });

  doc
    .font('Helvetica')
    .fontSize(12)
    .fillColor('#334155')
    .text('Career Roadmap Completion Report', 0, 152, { align: 'center', width: pageWidth });

  doc
    .moveTo(120, 182)
    .lineTo(pageWidth - 120, 182)
    .lineWidth(1)
    .strokeColor('#d1d5db')
    .stroke();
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

    return res.status(200).json({
      success: true,
      valid: true,
      report: {
        enrollmentId: String(enrollment._id),
        userName: user?.fullName || 'NextOrbit Learner',
        careerTitle: enrollment.careerName,
        selectedDomain,
        selectedSkills,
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

    const snapshot = buildCompletionSnapshot(blueprint.roadmapData, enrollment);
    const selectedDomainLabel = buildSelectedDomainLabel(blueprint);
    const completedSkillsText = buildSelectedSkillsLabel(blueprint);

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

    doc
      .roundedRect(contentX - 14, 214, contentW + 28, 320, 10)
      .lineWidth(0.8)
      .strokeColor('#cbd5e1')
      .stroke();

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#0f172a')
      .text('Official Completion Record', 0, 232, { align: 'center', width: pageWidth });

    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#334155')
      .text(`Date Issued: ${reportDate}`, contentX, 264, { width: contentW, align: 'right' });

    const fieldRows = [
      ['Full Name', learnerName],
      ['Career Interest / Title', enrollment.careerName],
      ['Selected Domain', selectedDomainLabel || snapshot.domainLabel],
      ['Completed Skills', completedSkillsText],
      ['Completion Status', 'Completed (100%)'],
      ['Completion Date', completionDate]
    ];

    let rowY = 294;
    const labelW = 180;
    const valueX = contentX + 190;
    const valueW = contentW - 190;
    const rowGap = 12;
    const minRowHeight = 24;

    fieldRows.forEach(([label, value], index) => {
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor('#1e293b')
        .text(label, contentX, rowY, { width: labelW });

      const valueText = String(value || '-');
      doc.font('Helvetica').fontSize(10.5);
      const measuredHeight = doc.heightOfString(valueText, { width: valueW });
      const rowHeight = Math.max(minRowHeight, measuredHeight);

      doc
        .font('Helvetica')
        .fontSize(10.5)
        .fillColor('#0f172a')
        .text(valueText, valueX, rowY, { width: valueW });

      if (index < fieldRows.length - 1) {
        doc
          .moveTo(contentX, rowY + rowHeight + 8)
          .lineTo(contentX + contentW, rowY + rowHeight + 8)
          .lineWidth(0.6)
          .strokeColor('#e2e8f0')
          .stroke();
      }

      rowY += rowHeight + rowGap;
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
