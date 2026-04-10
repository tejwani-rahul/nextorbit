const {
  finalSkillSchema,
  validateUniqueIds,
  validateTimeEstimates,
} = require('../../schemas/skillLearningSchema');
const { generateSkillRoadmapPlan } = require('./plannerLayer');
const { expandSkillRoadmapPlan } = require('./learningLayer');

async function runSkillRoadmapPipeline(skillName, context = {}) {
  const plan = await generateSkillRoadmapPlan(skillName, context);
  const detailedSkill = await expandSkillRoadmapPlan(plan);

  const finalSkill = finalSkillSchema.parse({
    ...detailedSkill,
    name: detailedSkill.skillName || skillName,
  });

  const idValidation = validateUniqueIds(finalSkill);
  if (!idValidation.valid) {
    throw new Error(`Duplicate IDs found: ${idValidation.duplicates.join(', ')}`);
  }

  const timeValidation = validateTimeEstimates(finalSkill);
  if (timeValidation.warnings.length > 0) {
    console.warn('[Skill Pipeline] Time estimate warnings:', timeValidation.warnings);
  }

  return {
    finalSkill,
    validation: {
      ids: idValidation,
      timeEstimates: timeValidation,
    },
  };
}

module.exports = {
  runSkillRoadmapPipeline,
};
