const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');
const Certificate = require('../models/Certificate');
const User = require('../models/User');
const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');

const CERTIFICATE_LOGO_PATH = path.resolve(__dirname, '../../frontend/public/NextOrbit-Logo.png');

/**
 * Certificate Controller
 * 
 * Handles certificate generation and verification for users who complete
 * 100% of a skill roadmap.
 */

/**
 * Calculate overall progress for a skill enrollment
 * Returns progress percentage (0-100)
 */
const calculateOverallProgress = (enrollment) => {
  const allTopics = [
    ...(enrollment.progress?.beginner || []),
    ...(enrollment.progress?.intermediate || []),
    ...(enrollment.progress?.advanced || [])
  ];

  if (!allTopics.length) return 0;

  const completedCount = allTopics.filter(t => t.completed).length;
  return Math.round((completedCount / allTopics.length) * 100);
};

/**
 * Calculate progress for a specific level
 */
const calculateLevelProgress = (enrollment, level) => {
  const topics = enrollment.progress?.[level] || [];
  if (!topics.length) return 0;
  const completedCount = topics.filter(t => t.completed).length;
  return Math.round((completedCount / topics.length) * 100);
};

// @desc    Generate certificate PDF for a completed skill or specific level
// @route   GET /api/certificates/generate/:skillId?level=beginner|intermediate|advanced
// @access  Private
exports.generateCertificate = async (req, res) => {
  try {
    const { skillId } = req.params;
    const levelParam = (req.query.level || '').toString().toLowerCase();
    const isLevelScope = ['beginner', 'intermediate', 'advanced'].includes(levelParam);
    const { id: clerkUserId } = req.clerkUser;
    
    // Find MongoDB user
    const user = await User.findOne({ clerkUserId });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found. Please sync your account first.',
      });
    }
    
    // Find the skill
    const skill = await Skill.findById(skillId);
    if (!skill) {
      return res.status(404).json({
        success: false,
        message: 'Skill not found.',
      });
    }
    
    // Find user's enrollment for this skill
    const enrollment = await SkillEnrollment.findOne({
      userId: user._id,
      skillId: skill._id,
    });
    
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'You are not enrolled in this skill.',
      });
    }
    
    // Verify completion (overall or per-level)
    let progressPercentage;

    if (isLevelScope) {
      progressPercentage = calculateLevelProgress(enrollment, levelParam);

      if (progressPercentage < 100 || !enrollment.levels?.[levelParam]?.completed) {
        const prettyLevel = levelParam.charAt(0).toUpperCase() + levelParam.slice(1);
        return res.status(400).json({
          success: false,
          message: `Certificate cannot be issued. You have completed ${progressPercentage || 0}% of the ${prettyLevel} level. Please complete this level to receive your certificate.`,
          progress: progressPercentage || 0,
          level: levelParam,
        });
      }
    } else {
      progressPercentage = calculateOverallProgress(enrollment);

      if (progressPercentage < 100) {
        return res.status(400).json({
          success: false,
          message: `Certificate cannot be issued. You have completed ${progressPercentage}% of the roadmap. Please complete 100% to receive your certificate.`,
          progress: progressPercentage,
        });
      }
    }

    // Check if certificate already exists
    const lookup = {
      userId: user._id,
      skillId: skill._id,
    };
    if (isLevelScope) {
      lookup.level = levelParam;
    }

    let certificate = await Certificate.findOne(lookup);
    
    // If not exists, create new certificate record
    if (!certificate) {
      const payload = {
        userId: user._id,
        userName: user.fullName,
        careerPath: skill.name,
        skillId: skill._id,
        completionDate: new Date(),
      };

      if (isLevelScope) {
        payload.level = levelParam;
      }

      certificate = await Certificate.create(payload);
    }
    
    // Generate PDF
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 50,
    });
    
    // Set response headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="NextOrbit_Certificate_${skill.slug}_${certificate.certificateId}.pdf"`
    );
    
    // Pipe PDF to response
    doc.pipe(res);
    
    // PDF Content Generation - Professional Design
    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const centerX = pageWidth / 2;
    const contentWidth = pageWidth - 180;

    // Keep dynamic strings on one line and prevent layout collisions.
    const drawCenteredSingleLine = (text, y, maxFontSize, minFontSize, color = '#111827') => {
      let fontSize = maxFontSize;
      const safeText = (text || '').toString();

      while (fontSize > minFontSize) {
        doc.fontSize(fontSize).font('Helvetica-Bold');
        if (doc.widthOfString(safeText) <= contentWidth) break;
        fontSize -= 1;
      }

      doc.fontSize(fontSize)
        .fillColor(color)
        .font('Helvetica-Bold')
        .text(safeText, centerX - contentWidth / 2, y, {
          width: contentWidth,
          align: 'center',
          lineBreak: false,
          ellipsis: true,
        });
    };
    
    // ===== BACKGROUND GRADIENT EFFECT =====
    // Light cream/gold gradient background
    doc.rect(0, 0, pageWidth, pageHeight)
       .fill('#FFFEF7');
    
    // ===== DECORATIVE OUTER BORDER =====
    // Outer gold border
    doc.rect(20, 20, pageWidth - 40, pageHeight - 40)
       .lineWidth(4)
       .stroke('#B8860B');
    
    // Inner navy border
    doc.rect(30, 30, pageWidth - 60, pageHeight - 60)
       .lineWidth(2)
       .stroke('#1e3a5f');
    
    // Decorative inner line
    doc.rect(40, 40, pageWidth - 80, pageHeight - 80)
       .lineWidth(0.5)
       .stroke('#B8860B');
    
    // ===== CORNER ORNAMENTS =====
    const cornerSize = 40;
    const corners = [
      { x: 50, y: 50 },                           // Top-left
      { x: pageWidth - 50, y: 50 },               // Top-right
      { x: 50, y: pageHeight - 50 },              // Bottom-left
      { x: pageWidth - 50, y: pageHeight - 50 }   // Bottom-right
    ];
    
    corners.forEach((corner, index) => {
      doc.save();
      doc.translate(corner.x, corner.y);
      
      // Rotate for each corner
      if (index === 1) doc.rotate(90);
      if (index === 2) doc.rotate(-90);
      if (index === 3) doc.rotate(180);
      
      // Draw corner ornament
      doc.moveTo(0, 0)
         .lineTo(cornerSize, 0)
         .lineWidth(2)
         .stroke('#B8860B');
      doc.moveTo(0, 0)
         .lineTo(0, cornerSize)
         .lineWidth(2)
         .stroke('#B8860B');
      
      // Small decorative circle
      doc.circle(0, 0, 4)
         .fill('#B8860B');
      
      doc.restore();
    });
    
     // ===== LOGO SECTION =====
     if (fs.existsSync(CERTIFICATE_LOGO_PATH)) {
      doc.image(CERTIFICATE_LOGO_PATH, centerX - 60, 46, {
        fit: [120, 52],
        align: 'center'
      });
     } else {
      // Fallback if logo file is missing
      doc.circle(centerX, 75, 25)
        .lineWidth(2)
        .stroke('#1e3a5f');

      doc.circle(centerX, 75, 8)
        .fill('#10B981');

      doc.circle(centerX + 20, 65, 4)
        .fill('#B8860B');
     }
    
    // Platform Name with elegant styling
    doc.fontSize(28)
       .fillColor('#1e3a5f')
       .font('Helvetica-Bold')
       .text('NextOrbit', 0, 108, { align: 'center', width: pageWidth });
    
    // Tagline
    doc.fontSize(10)
       .fillColor('#6b7280')
       .font('Helvetica')
       .text('Your Journey to Excellence', 0, 138, { align: 'center', width: pageWidth });
    
    // ===== DECORATIVE DIVIDER =====
    const dividerY = 160;
    doc.moveTo(centerX - 200, dividerY)
       .lineTo(centerX - 30, dividerY)
       .lineWidth(1)
       .stroke('#B8860B');
    
    // Center star ornament
    doc.save();
    doc.translate(centerX, dividerY);
    for (let i = 0; i < 5; i++) {
      doc.rotate(72);
      doc.moveTo(0, -8).lineTo(0, 8).stroke('#B8860B');
    }
    doc.restore();
    doc.circle(centerX, dividerY, 4).fill('#B8860B');
    
    doc.moveTo(centerX + 30, dividerY)
       .lineTo(centerX + 200, dividerY)
       .lineWidth(1)
       .stroke('#B8860B');
    
    // ===== MAIN TITLE =====
    doc.fontSize(38)
       .fillColor('#1e3a5f')
       .font('Helvetica-Bold')
       .text('Certificate of Completion', 0, 180, { align: 'center', width: pageWidth });
    
    // ===== SUBTITLE =====
    doc.fontSize(14)
       .fillColor('#4b5563')
       .font('Helvetica')
       .text('This certificate is proudly presented to', 0, 230, { align: 'center', width: pageWidth });
    
    // ===== USER NAME BOX =====
    const nameBoxY = 250;
    const nameBoxWidth = 400;
    const nameBoxHeight = 55;
    
    // Subtle background for name
    doc.roundedRect(centerX - nameBoxWidth/2, nameBoxY, nameBoxWidth, nameBoxHeight, 5)
       .fill('#F0FDF4');
    doc.roundedRect(centerX - nameBoxWidth/2, nameBoxY, nameBoxWidth, nameBoxHeight, 5)
       .lineWidth(1)
       .stroke('#10B981');
    
    // User Name
    drawCenteredSingleLine(user.fullName, nameBoxY + 12, 32, 20, '#065F46');
    
    // ===== ACHIEVEMENT STATEMENT =====
    const prettyLevel = isLevelScope
      ? levelParam.charAt(0).toUpperCase() + levelParam.slice(1)
      : null;

    const achievementLine = isLevelScope
      ? `for successfully completing the ${prettyLevel} level of`
      : 'for successfully completing the comprehensive career roadmap in';

    doc.fontSize(13)
       .fillColor('#374151')
       .font('Helvetica')
       .text(achievementLine, 0, 320, { align: 'center', width: pageWidth });
    
    // ===== CAREER PATH NAME =====
    drawCenteredSingleLine(skill.name, 345, 26, 16, '#1e3a5f');
    
    // Skill category badge
    doc.roundedRect(centerX - 60, 380, 120, 24, 12)
       .fill('#EEF2FF');
    doc.fontSize(10)
       .fillColor('#4F46E5')
       .font('Helvetica-Bold')
       .text(skill.category.toUpperCase(), 0, 386, { align: 'center', width: pageWidth });
    
     // ===== COMPLETION DETAILS =====
    const completionDateFormatted = certificate.completionDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    
     // Date and certificate ID section
     const detailsY = 416;

     // Visual divider between the 2 detail columns
     doc.moveTo(centerX, detailsY - 6)
       .lineTo(centerX, detailsY + 38)
       .lineWidth(0.8)
       .stroke('#D1D5DB');

    doc.fontSize(11)
       .fillColor('#6b7280')
       .font('Helvetica')
       .text('Date of Completion', centerX - 180, detailsY, { width: 150, align: 'center' });
    
    doc.fontSize(12)
       .fillColor('#111827')
       .font('Helvetica-Bold')
       .text(completionDateFormatted, centerX - 180, detailsY + 16, { width: 150, align: 'center' });
    
    // Certificate ID section
    doc.fontSize(11)
       .fillColor('#6b7280')
       .font('Helvetica')
       .text('Certificate ID', centerX + 30, detailsY, { width: 150, align: 'center' });
    
    doc.fontSize(10)
       .fillColor('#111827')
       .font('Helvetica-Bold')
       .text(certificate.certificateId, centerX + 30, detailsY + 16, { width: 150, align: 'center' });
    
    // ===== SIGNATURE LINE =====
     const signatureY = 452;
    
    // Signature line
    doc.moveTo(centerX - 100, signatureY + 20)
       .lineTo(centerX + 100, signatureY + 20)
       .lineWidth(1)
       .stroke('#9ca3af');
    
    doc.fontSize(10)
       .fillColor('#6b7280')
       .font('Helvetica')
       .text('Authorized Signature', 0, signatureY + 25, { align: 'center', width: pageWidth });

     // Footer divider creates a clear bottom information zone.
     const footerDividerY = pageHeight - 78;
     doc.moveTo(70, footerDividerY)
       .lineTo(pageWidth - 70, footerDividerY)
       .lineWidth(0.8)
       .stroke('#D1D5DB');
    
    // ===== FOOTER =====
    // Achievement icons row
    const iconsY = pageHeight - 90;
    
    // Left star
    doc.circle(centerX - 100, iconsY, 8).fill('#B8860B');
    // Center badge
    doc.circle(centerX, iconsY, 12).lineWidth(2).stroke('#1e3a5f');
    doc.circle(centerX, iconsY, 6).fill('#10B981');
    // Right star
    doc.circle(centerX + 100, iconsY, 8).fill('#B8860B');
    
    // Verification URL (on page 1 bottom)
    doc.fontSize(9)
       .fillColor('#4b5563')
       .font('Helvetica')
       .text(
         'Verify at: nextorbit.com/verify/' + certificate.certificateId,
         0, pageHeight - 66,
         { align: 'center', width: pageWidth, lineBreak: false, ellipsis: true }
       );

    // Required bottom line
    doc.fontSize(7.5)
       .fillColor('#5A6780')
       .font('Helvetica-Oblique')
       .text(
         'NextOrbit AI Generated Certificate',
         pageWidth - 320, pageHeight - 86,
         { align: 'right', width: 260, lineBreak: false, ellipsis: true }
       );
    
    // Finalize PDF
    doc.end();
    
  } catch (error) {
    console.error('[CERTIFICATE] Generation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate certificate. Please try again later.',
    });
  }
};

// @desc    Check certificate eligibility for a skill or specific level
// @route   GET /api/certificates/check/:skillId?level=beginner|intermediate|advanced
// @access  Private
exports.checkCertificateEligibility = async (req, res) => {
  try {
    const { skillId } = req.params;
    const levelParam = (req.query.level || '').toString().toLowerCase();
    const isLevelScope = ['beginner', 'intermediate', 'advanced'].includes(levelParam);
    const { id: clerkUserId } = req.clerkUser;
    
    // Find MongoDB user
    const user = await User.findOne({ clerkUserId });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }
    
    // Find user's enrollment for this skill
    const enrollment = await SkillEnrollment.findOne({
      userId: user._id,
      skillId,
    });
    
    if (!enrollment) {
      return res.status(200).json({
        success: true,
        eligible: false,
        progress: 0,
        message: 'Not enrolled in this skill.',
      });
    }
    
    let progressPercentage;
    let eligible;

    if (isLevelScope) {
      progressPercentage = calculateLevelProgress(enrollment, levelParam);
      eligible = progressPercentage === 100 && enrollment.levels?.[levelParam]?.completed;
    } else {
      progressPercentage = calculateOverallProgress(enrollment);
      eligible = progressPercentage === 100;
    }

    // Check if certificate already issued
    const lookup = {
      userId: user._id,
      skillId,
    };
    if (isLevelScope) {
      lookup.level = levelParam;
    }

    const existingCertificate = await Certificate.findOne(lookup);
    
    return res.status(200).json({
      success: true,
      eligible,
      progress: progressPercentage,
      alreadyIssued: !!existingCertificate,
      certificateId: existingCertificate?.certificateId || null,
      message: eligible 
        ? 'You are eligible to download your certificate!'
        : `Complete ${Math.max(0, 100 - (progressPercentage || 0))}% more to unlock your certificate.`,
    });
    
  } catch (error) {
    console.error('[CERTIFICATE] Eligibility check error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to check certificate eligibility.',
    });
  }
};

// @desc    Verify a certificate by its ID
// @route   GET /api/certificates/verify/:certificateId
// @access  Public
exports.verifyCertificate = async (req, res) => {
  try {
    const { certificateId } = req.params;
    
    const certificate = await Certificate.findOne({ certificateId })
      .populate('userId', 'fullName email')
      .populate('skillId', 'name slug category');
    
    if (!certificate) {
      return res.status(404).json({
        success: false,
        valid: false,
        message: 'Certificate not found. This certificate ID is invalid.',
      });
    }
    
    return res.status(200).json({
      success: true,
      valid: true,
      certificate: {
        certificateId: certificate.certificateId,
        userName: certificate.userName,
        careerPath: certificate.careerPath,
        completionDate: certificate.completionDate,
        skill: certificate.skillId,
        issuedAt: certificate.createdAt,
      },
    });
    
  } catch (error) {
    console.error('[CERTIFICATE] Verification error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify certificate.',
    });
  }
};

// @desc    Get all certificates for current user
// @route   GET /api/certificates/my-certificates
// @access  Private
exports.getMyCertificates = async (req, res) => {
  try {
    const { id: clerkUserId } = req.clerkUser;
    
    // Find MongoDB user
    const user = await User.findOne({ clerkUserId });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }
    
    const certificates = await Certificate.find({ userId: user._id })
      .populate('skillId', 'name slug icon category')
      .sort({ createdAt: -1 });
    
    return res.status(200).json({
      success: true,
      count: certificates.length,
      data: certificates.map(cert => ({
        id: cert._id,
        certificateId: cert.certificateId,
        careerPath: cert.careerPath,
        level: cert.level,
        completionDate: cert.completionDate,
        skill: cert.skillId,
        createdAt: cert.createdAt,
      })),
    });
    
  } catch (error) {
    console.error('[CERTIFICATE] Fetch certificates error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch certificates.',
    });
  }
};
