const Certificate = require('../models/Certificate');
const SkillEnrollment = require('../models/SkillEnrollment');
const Skill = require('../models/Skill');
const User = require('../models/User');

function calculateOverallProgress(enrollment) {
  const allTopics = [
    ...(enrollment.progress?.beginner || []),
    ...(enrollment.progress?.intermediate || []),
    ...(enrollment.progress?.advanced || [])
  ];

  if (!allTopics.length) return 0;
  const completedCount = allTopics.filter(t => t.completed).length;
  return Math.round((completedCount / allTopics.length) * 100);
}

function isFullyCompleted(enrollment) {
  const levels = enrollment.levels || {};
  const allLevelsCompleted = levels.beginner?.completed && levels.intermediate?.completed && levels.advanced?.completed;
  return allLevelsCompleted && calculateOverallProgress(enrollment) === 100;
}

async function ensureSkillCompletionCertificate(userId, skillId) {
  const [user, skill, enrollment] = await Promise.all([
    User.findById(userId).lean(),
    Skill.findById(skillId).lean(),
    SkillEnrollment.findOne({ userId, skillId })
  ]);

  if (!user || !skill || !enrollment) {
    return { issued: false, reason: 'missing-user-skill-or-enrollment' };
  }

  if (!isFullyCompleted(enrollment)) {
    return { issued: false, reason: 'not-fully-completed' };
  }

  const existing = await Certificate.findOne({ userId, skillId }).lean();
  if (existing) {
    return { issued: false, reason: 'already-issued', certificateId: existing.certificateId };
  }

  const certificate = await Certificate.create({
    userId,
    userName: user.fullName,
    careerPath: skill.name,
    skillId,
    completionDate: new Date()
  });

  return { issued: true, certificateId: certificate.certificateId };
}

module.exports = {
  ensureSkillCompletionCertificate,
  calculateOverallProgress,
  isFullyCompleted
};
