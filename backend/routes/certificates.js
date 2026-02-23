const express = require('express');
const router = express.Router();
const {
  generateCertificate,
  checkCertificateEligibility,
  verifyCertificate,
  getMyCertificates,
} = require('../controllers/certificateController');
const authMiddleware = require('../middleware/authMiddleware');

// Public routes
// Verify certificate by ID (for external verification)
router.get('/verify/:certificateId', verifyCertificate);

// Protected routes
// Generate and download certificate PDF
router.get('/generate/:skillId', authMiddleware, generateCertificate);

// Check if user is eligible for certificate
router.get('/check/:skillId', authMiddleware, checkCertificateEligibility);

// Get all user's certificates
router.get('/my-certificates', authMiddleware, getMyCertificates);

module.exports = router;
