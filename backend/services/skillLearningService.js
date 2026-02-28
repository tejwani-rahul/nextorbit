const Skill = require('../models/Skill');
const SkillEnrollment = require('../models/SkillEnrollment');
const { callLLMWithFallback, parseJSONResponse } = require('./roadmapLLMService');
const { semanticSkillSearch } = require('./skillSemanticSearchService');
const { generateEmbedding } = require('../utils/embeddingService');
const { 
  plannerOutputSchema, 
  builderOutputSchema, 
  finalSkillSchema,
  validateUniqueIds,
  validateTimeEstimates
} = require('../schemas/skillLearningSchema');

/**
 * Skill Learning Service
 * 
 * Multi-LLM Architecture (following Career Roadmap patterns):
 * 1. Semantic Search Check - See if skill exists
 * 2. Planner LLM (Pass 1) - Generate high-level structure
 * 3. Builder LLM (Pass 2) - Expand with detailed content
 * 4. Validation & Storage - Save with embeddings
 * 
 * Responsibilities:
 * - Skill existence detection via semantic search
 * - LLM-based skill generation (2-pass system)
 * - Structured content validation
 * - Embedding generation and storage
 * - Enrollment management integration
 */

// ─── Core Models Configuration ────────────────────────

const SKILL_PLANNER_MODEL = process.env.SKILL_PLANNER_MODEL || "llama-3.3-70b-versatile";
const SKILL_BUILDER_MODEL = process.env.SKILL_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct";

// ─── Pass 1: High-Level Skill Planning ───────────────

/**
 * Generate high-level skill structure (Planner LLM)
 */
const generateSkillStructure = async (skillName, context = {}) => {
  const { targetLevel, timeConstraint, userExperience } = context;
  
  console.log(`🎯 [Skill Planner] Generating structure for: "${skillName}"`);
  
  const prompt = `You are a **Senior Learning Architect** specializing in skill-based education design.

Your task: Create a comprehensive learning structure for the skill "${skillName}".

CONTEXT:
${targetLevel ? `- Target Level: ${targetLevel}` : ''}
${timeConstraint?.maxHours ? `- Time Constraint: ${timeConstraint.maxHours} hours maximum` : ''}
${timeConstraint?.preferredPace ? `- Preferred Pace: ${timeConstraint.preferredPace}` : ''}
${userExperience ? `- User Experience: ${userExperience}` : ''}

INSTRUCTIONS:
Design a 3-level progressive skill curriculum (Beginner → Intermediate → Advanced).

For EACH level, define:
1. **Level Info**: Title, description, prerequisites, learning objectives
2. **Modules**: 3-8 modules per level, each with clear scope and time estimates
3. **Structure**: Logical progression that builds knowledge systematically

Key Requirements:
- **Realistic Time Estimates**: Based on average learner pace
- **Clear Prerequisites**: What's needed before each level
- **Practical Focus**: Include real-world applications and projects
- **Progressive Difficulty**: Each level significantly builds on the previous
- **Industry Relevance**: Align with current market demands

OUTPUT (strict JSON, no markdown):
{
  "skillName": "${skillName}",
  "description": "Comprehensive overview...",
  "category": "Programming|Data|Design|Business|Technology",
  "levels": [
    {
      "level": "beginner",
      "title": "Foundation Level Title",
      "description": "What learners will achieve...", 
      "prerequisites": ["Basic requirement 1", "Basic requirement 2"],
      "learningObjectives": ["Objective 1", "Objective 2", "..."],
      "estimatedTime": { "hours": 25, "minutes": 0 },
      "modules": [
        {
          "id": "beginner-module-1",
          "title": "Module Title",
          "description": "Module description...",
          "estimatedTime": { "hours": 8, "minutes": 30 },
          "order": 1
        }
      ]
    }
  ],
  "totalEstimatedTime": { "hours": 85, "minutes": 0 },
  "keySkillAreas": ["Area 1", "Area 2", "Area 3", "..."],
  "realWorldApplications": [
    {
      "title": "Application Title",
      "description": "How this skill applies...",
      "industry": "Tech|Healthcare|Finance|etc",
      "complexity": "beginner"
    }
  ],
  "reasoning": "Explain the structure design choices..."
}`;

  try {
    const response = await callLLMWithFallback(prompt, {
      systemPrompt: "You are a Skill Architecture API. Output valid JSON only. Be comprehensive and practical.",
      temperature: 0.3,
      maxTokens: 4000,
      groqModel: SKILL_PLANNER_MODEL,
      _label: `Planner:${skillName}`
    });

    const parsed = parseJSONResponse(response);
    
    // Validate with Zod schema
    const validated = plannerOutputSchema.parse(parsed);
    
    console.log(`✅ [Skill Planner] Generated structure with ${validated.levels.length} levels`);
    return validated;
    
  } catch (error) {
    console.error(`❌ [Skill Planner] Failed:`, error.message);
    throw new Error(`Skill structure generation failed: ${error.message}`);
  }
};

// ─── Pass 2: Detailed Content Expansion ──────────────

/**
 * Expand modules with detailed topics and tasks (Builder LLM)
 */
const expandSkillContent = async (skillStructure) => {
  console.log(`🏗️ [Skill Builder] Expanding content for: "${skillStructure.skillName}"`);
  
  const prompt = `You are a **Expert Curriculum Developer** with deep expertise in instructional design.

Given this skill structure, expand each module with detailed learning content:

SKILL STRUCTURE:
${JSON.stringify(skillStructure, null, 2)}

EXPANSION INSTRUCTIONS:

For EACH module in EACH level, create:

1. **Detailed Topics** (2-6 topics per module):
   - Clear topic titles and descriptions
   - 2-4 learning outcomes per topic  
   - 2-6 subtopics with key points
   - Realistic time estimates

2. **Practical Tasks** (per topic):
   - Theoretical understanding tasks
   - Hands-on exercises
   - Real-world projects  
   - Assessment activities

3. **Module Projects** (optional but recommended):
   - Capstone project that integrates module learning
   - Clear requirements and deliverables
   - Appropriate difficulty level

4. **Enhanced Metadata**:
   - Skill dependencies (prerequisite skills)
   - Career path connections
   - Industry applications

QUALITY STANDARDS:
- **Granular But Not Overwhelming**: Strike balance between detail and usability
- **Progressive Complexity**: Each element builds on previous knowledge
- **Actionable Tasks**: Every task should have clear, measurable outcomes
- **Industry Aligned**: Content should reflect current industry practices

OUTPUT (strict JSON, no markdown):
{
  "skillName": "...",
  "description": "...",
  "category": "...", 
  "levels": [
    {
      "level": "beginner",
      "title": "...",
      "description": "...",
      "prerequisites": [...],
      "learningObjectives": [...],
      "estimatedTime": {...},
      "modules": [
        {
          "id": "...",
          "title": "...",
          "description": "...",
          "learningObjectives": [...],
          "estimatedTime": {...},
          "order": 1,
          "topics": [
            {
              "id": "topic-id",
              "title": "Topic Title",
              "description": "Detailed description...",
              "learningOutcomes": ["Outcome 1", "Outcome 2"],
              "estimatedTime": {...},
              "order": 1,
              "subtopics": [
                {
                  "id": "subtopic-id", 
                  "title": "Subtopic Title",
                  "description": "Description...",
                  "keyPoints": ["Point 1", "Point 2"],
                  "estimatedTime": {...},
                  "order": 1,
                  "tasks": [...]
                }
              ],
              "practicalTasks": [...]
            }
          ],
          "moduleProject": {
            "title": "Project Title",
            "description": "Project description...",
            "requirements": ["Req 1", "Req 2"],
            "estimatedTime": {...},
            "difficulty": "beginner"
          }
        }
      ]
    }
  ],
  "totalEstimatedTime": {...},
  "keySkillAreas": [...],
  "realWorldApplications": [...],
  "skillDependencies": [
    {
      "skillName": "Prerequisite Skill",
      "level": "beginner",
      "reason": "Why this is needed..."
    }
  ],
  "careerPaths": [
    {
      "title": "Career Path",
      "description": "Description...",
      "requiredLevel": "intermediate", 
      "salaryRange": "Optional range",
      "growthPotential": "high"
    }
  ],
  "reasoning": "Explain the detailed expansion choices..."
}`;

  try {
    const response = await callLLMWithFallback(prompt, {
      systemPrompt: "You are a Detailed Curriculum API. Output valid JSON only. Be thorough and specific.",
      temperature: 0.2, // Lower temperature for more structured output
      maxTokens: 6000,  // More tokens for detailed content
      groqModel: SKILL_BUILDER_MODEL,
      _label: `Builder:${skillStructure.skillName}`
    });

    const parsed = parseJSONResponse(response);
    
    // Validate with Zod schema
    const validated = builderOutputSchema.parse(parsed);
    
    console.log(`✅ [Skill Builder] Expanded with ${validated.levels.reduce((sum, level) => sum + level.modules.length, 0)} modules`);
    return validated;
    
  } catch (error) {
    console.error(`❌ [Skill Builder] Failed:`, error.message);
    throw new Error(`Skill content expansion failed: ${error.message}`);
  }
};

// ─── Main Skill Analysis & Generation ─────────────────

/**
 * Analyze skill request and return existing or generate new
 * 
 * @param {string} skillName - User input skill name
 * @param {Object} options - Analysis options
 * @returns {Promise<Object>} - Analysis result with skill data
 */
exports.analyzeSkill = async (skillName, options = {}) => {
  const { 
    similarityThreshold = 0.80, 
    forceNew = false,
    targetLevel,
    timeConstraint 
  } = options;
  
  console.log(`🔍 [Skill Analysis] Analyzing: "${skillName}"`);
  
  // ========================================
  // STEP 1: SEMANTIC SEARCH CHECK
  // ========================================
  
  if (!forceNew) {
    console.log(`   Checking if skill exists (threshold: ${similarityThreshold})...`);
    
    const searchResult = await semanticSkillSearch(skillName, similarityThreshold);
    
    switch (searchResult.status) {
      case 'EXACT':
      case 'MATCH':
        console.log(`   ✅ Found existing skill: "${searchResult.data.name}"`);
        return {
          status: 'EXISTING',
          skill: searchResult.data,
          score: searchResult.score,
          action: 'use_existing'
        };
        
      case 'AMBIGUOUS':
        console.log(`   ⚠️ Multiple similar skills found`);
        return {
          status: 'AMBIGUOUS',
          skill: null,
          matches: searchResult.matches,
          score: searchResult.score,
          action: 'choose_or_create'
        };
        
      case 'NO_MATCH':
        console.log(`   ❌ No similar skills found, proceeding with generation`);
        break;
        
      default:
        console.log(`   ❓ Unknown search status, proceeding with generation`);
        break;
    }
  } else {
    console.log(`   Force generation requested, skipping search`);
  }
  
  // ========================================
  // STEP 2: GENERATE NEW SKILL
  // ========================================
  
  console.log(`   🔄 Generating new skill...`);
  
  try {
    // Pass 1: Generate structure
    const skillStructure = await generateSkillStructure(skillName, {
      targetLevel,
      timeConstraint
    });
    
    // Pass 2: Expand content
    const detailedSkill = await expandSkillContent(skillStructure);
    
    // Validate final structure
    const finalSkill = finalSkillSchema.parse(detailedSkill);
    
    // Cross-validation
    const idValidation = validateUniqueIds(finalSkill);
    if (!idValidation.valid) {
      throw new Error(`Duplicate IDs found: ${idValidation.duplicates.join(', ')}`);
    }
    
    const timeValidation = validateTimeEstimates(finalSkill);
    if (timeValidation.warnings.length > 0) {
      console.warn(`⚠️ Time estimate warnings:`, timeValidation.warnings);
    }
    
    console.log(`✅ [Skill Analysis] Generated skill with validation passed`);
    
    return {
      status: 'GENERATED',
      skill: finalSkill,
      score: null,
      action: 'save_new',
      validation: {
        ids: idValidation,
        timeEstimates: timeValidation
      }
    };
    
  } catch (error) {
    console.error(`❌ [Skill Analysis] Generation failed:`, error.message);
    throw error;
  }
};

// ─── Skill Storage & Embedding Generation ─────────────

/**
 * Save generated skill to database with embeddings
 */
exports.saveGeneratedSkill = async (skillData, generationMetadata = {}) => {
  console.log(`💾 [Skill Storage] Saving: "${skillData.name}"`);
  
  try {
    // Generate slug
    const slug = skillData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    
    // Check for slug collision
    let uniqueSlug = slug;
    let counter = 1;
    while (await Skill.findOne({ slug: uniqueSlug })) {
      uniqueSlug = `${slug}-${counter}`;
      counter++;
    }
    
    // Generate embedding for semantic search
    const embeddingText = [
      skillData.name,
      skillData.description,
      skillData.category,
      ...(skillData.keySkillAreas || [])
    ].join(' ');
    
    console.log(`   Generating embedding vector...`);
    const intentVector = await generateEmbedding(embeddingText);
    
    // Generate aliases for search
    const aliases = generateSkillAliases(skillData.name);
    
    // Prepare skill document
    const skillDoc = new Skill({
      // Basic info
      name: skillData.name,
      slug: uniqueSlug,
      description: skillData.description,
      category: skillData.category,
      icon: getSkillIcon(skillData.category),
      
      // LLM-generated content
      levels: skillData.levels,
      totalEstimatedTime: skillData.totalEstimatedTime,
      keySkillAreas: skillData.keySkillAreas,
      realWorldApplications: skillData.realWorldApplications,
      skillDependencies: skillData.skillDependencies,
      careerPaths: skillData.careerPaths,
      
      // Legacy backward compatibility
      roadmap: convertToLegacyRoadmap(skillData.levels),
      
      // Search and embeddings
      intentVector,
      aliases,
      searchTags: generateSearchTags(skillData),
      
      // Generation metadata
      isLLMGenerated: true,
      generationMetadata: {
        ...generationMetadata,
        generatedAt: new Date(),
        validationStatus: 'validated'
      },
      
      // Platform settings
      status: 'active',
      features: {
        hasChat: true,
        hasCertificate: true,
        hasProjects: skillData.levels.some(level => 
          level.modules?.some(module => module.moduleProject)
        ),
        hasQuizzes: false // Will be enabled when quiz system is implemented
      }
    });
    
    // Calculate and set enrichment status
    skillDoc.updateEnrichmentStatus();
    
    await skillDoc.save();
    
    console.log(`✅ [Skill Storage] Saved successfully with ID: ${skillDoc._id}`);
    
    return skillDoc;
    
  } catch (error) {
    console.error(`❌ [Skill Storage] Failed:`, error.message);
    throw error;
  }
};

// ─── Enrollment Management ────────────────────────────

/**
 * Enroll user in a skill (new system)
 */
exports.enrollUserInSkill = async (userId, skillId, enrollmentOptions = {}) => {
  console.log(`📝 [Skill Enrollment] Enrolling user ${userId} in skill ${skillId}`);
  
  try {
    const skill = await Skill.findById(skillId);
    if (!skill) {
      throw new Error('Skill not found');
    }
    
    // Check if already enrolled
    const existingEnrollment = await SkillEnrollment.findOne({ userId, skillId });
    if (existingEnrollment) {
      console.log(`   User already enrolled`);
      return {
        enrollment: existingEnrollment,
        isNew: false
      };
    }
    
    // Create new enrollment
    const enrollment = new SkillEnrollment({
      userId,
      skillId,
      levels: {
        beginner: { enrolled: false, completed: false },
        intermediate: { enrolled: false, completed: false },
        advanced: { enrolled: false, completed: false }
      },
      progress: {
        beginner: [],
        intermediate: [],
        advanced: []
      }
    });
    
    // Auto-enroll in beginner level if requested
    if (enrollmentOptions.autoStartBeginner !== false) {
      enrollment.levels.beginner.enrolled = true;
      enrollment.levels.beginner.enrolledAt = new Date();
      
      // Initialize progress tracking for beginner topics
      const beginnerLevel = skill.levels?.find(l => l.level === 'beginner') || 
                           skill.roadmap?.find(l => l.name === 'beginner');
      
      if (beginnerLevel) {
        const topics = beginnerLevel.topics || [];
        enrollment.progress.beginner = topics.map(topic => ({
          topicId: topic.id,
          completed: false
        }));
      }
    }
    
    await enrollment.save();
    
    // Update skill enrollment count
    skill.enrollmentCount = (skill.enrollmentCount || 0) + 1;
    await skill.save();
    
    console.log(`✅ [Skill Enrollment] Created successfully`);
    
    return {
      enrollment,
      isNew: true
    };
    
  } catch (error) {
    console.error(`❌ [Skill Enrollment] Failed:`, error.message);
    throw error;
  }
};

// ─── Utility Functions ────────────────────────────────

/**
 * Generate skill aliases for search
 */
const generateSkillAliases = (skillName) => {
  const normalized = skillName.toLowerCase().trim();
  const aliases = [normalized];
  
  // Add programming/development variants
  const words = normalized.split(/\s+/);
  if (!words.some(w => ['programming', 'development', 'dev'].includes(w))) {
    aliases.push(`${normalized} programming`);
    aliases.push(`${normalized} development`);
  }
  
  // Add learn/master variants
  aliases.push(`learn ${normalized}`);
  aliases.push(`master ${normalized}`);
  
  return [...new Set(aliases)];
};

/**
 * Generate search tags from skill data
 */
const generateSearchTags = (skillData) => {
  const tags = [
    skillData.category.toLowerCase(),
    ...skillData.keySkillAreas.map(area => area.toLowerCase()),
    ...skillData.levels.map(level => level.level)
  ];
  
  // Add industry tags
  skillData.realWorldApplications?.forEach(app => {
    if (app.industry) {
      tags.push(app.industry.toLowerCase());
    }
  });
  
  return [...new Set(tags)];
};

/**
 * Get appropriate icon for skill category
 */
const getSkillIcon = (category) => {
  const iconMap = {
    'Programming': '💻',
    'Data Science': '📊', 
    'Machine Learning': '🤖',
    'Web Development': '🌐',
    'Mobile Development': '📱',
    'Design': '🎨',
    'Business': '💼',
    'Technology': '⚙️',
    'DevOps': '🔧',
    'Cloud': '☁️'
  };
  
  return iconMap[category] || '📚';
};

/**
 * Convert new levels structure to legacy roadmap format (backward compatibility)
 */
const convertToLegacyRoadmap = (levels) => {
  return levels.map(level => ({
    name: level.level,
    topics: (level.topics || []).map(topic => ({
      id: topic.id,
      title: topic.title,
      description: topic.description,
      order: topic.order,
      quizId: null // Legacy field
    }))
  }));
};

module.exports = {
  analyzeSkill: exports.analyzeSkill,
  saveGeneratedSkill: exports.saveGeneratedSkill,
  enrollUserInSkill: exports.enrollUserInSkill
};