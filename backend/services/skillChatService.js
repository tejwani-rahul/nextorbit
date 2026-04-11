const { callLLMWithFallback, parseJSONResponse } = require('./roadmapLLMService');
const { semanticSkillSearch } = require('./skillSemanticSearchService');
const { generateEmbedding } = require('../utils/embeddingService');
const Skill = require('../models/Skill');
const SkillChatMessage = require('../models/SkillChatMessage');

/**
 * Skill Chat Service
 * 
 * Provides contextual AI assistance within skill learning modules.
 * Maintains conversation history per user session and provides responses
 * based on the selected skill, module, and topic context.
 * 
 * Features:
 * - Contextual responses based on current learning position
 * - Conversation history management
 * - Semantic retrieval of relevant module content
 * - Career relevance explanations
 * - Follow-up clarifications and examples
 */

// ─── Chat Configuration ───────────────────────────────

const SKILL_CHAT_MODEL = process.env.SKILL_CHAT_MODEL || "llama-3.3-70b-versatile";
const CONTEXT_WINDOW_SIZE = 8; // Number of previous messages to include
const MAX_CONTEXT_TOKENS = 2000; // Approximate token limit for context
const skillSemanticCache = new Map();

function cosineSimilarity(vectorA, vectorB) {
  if (!vectorA || !vectorB || vectorA.length !== vectorB.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < vectorA.length; i++) {
    dot += vectorA[i] * vectorB[i];
    magA += vectorA[i] * vectorA[i];
    magB += vectorB[i] * vectorB[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

async function getSemanticContext(skill, userMessage, userLevel) {
  try {
    const cacheKey = `${skill._id}:${userLevel}`;
    let entries = skillSemanticCache.get(cacheKey);

    if (!entries) {
      entries = [];
      const levels = Array.isArray(skill.levels) ? skill.levels : [];
      const currentLevel = levels.find(l => (l.level || l.name) === userLevel) || levels[0];

      if (!currentLevel) return [];

      for (const topic of (currentLevel.topics || [])) {
        entries.push({
          id: topic.id,
          text: `${topic.title}. ${topic.description || ''}`,
          embedding: await generateEmbedding(`${topic.title}. ${topic.description || ''}`)
        });
      }

      for (const moduleItem of (currentLevel.modules || [])) {
        entries.push({
          id: moduleItem.id,
          text: `${moduleItem.title}. ${moduleItem.description || ''}`,
          embedding: await generateEmbedding(`${moduleItem.title}. ${moduleItem.description || ''}`)
        });

        for (const topic of (moduleItem.topics || [])) {
          entries.push({
            id: topic.id,
            text: `${moduleItem.title} :: ${topic.title}. ${topic.description || ''}`,
            embedding: await generateEmbedding(`${moduleItem.title}. ${topic.title}. ${topic.description || ''}`)
          });
        }
      }

      skillSemanticCache.set(cacheKey, entries);
    }

    const queryEmbedding = await generateEmbedding(userMessage);
    const ranked = entries
      .map(entry => ({
        ...entry,
        score: cosineSimilarity(queryEmbedding, entry.embedding)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(item => item.text);

    return ranked;
  } catch (error) {
    console.warn('⚠️ [Skill Chat] Semantic context retrieval failed:', error.message);
    return [];
  }
}

// ─── System Prompts ───────────────────────────────────

const SKILL_CHAT_SYSTEM_PROMPT = `You are "SkillBot," a specialized AI learning assistant embedded within the NextOrbit skill learning platform.

**Your Role:**
- Provide contextual explanations for the current skill/module/topic
- Answer questions with practical, actionable guidance
- Offer career relevance context and real-world applications  
- Suggest follow-up exercises and clarifications
- Maintain focus on the learning objectives

**Context Awareness:**
You have access to:
- Current skill being studied  
- Current module and topic details
- User's learning progress and history
- Related concepts and prerequisites
- Real-world applications and examples

**Response Style:**
- **Concise but thorough**: Aim for 2-4 sentences for simple questions, longer for complex topics
- **Practical focus**: Always include actionable insights or examples
- **Progressive complexity**: Match your explanation depth to the user's current level
- **Career relevant**: Connect learning to real-world job applications when appropriate

**Capabilities:**
- Explain concepts with analogies and examples
- Provide code snippets and practical demonstrations
- Suggest practice exercises and projects
- Connect current topic to broader skill ecosystem
- Clarify prerequisites and next learning steps
- Offer industry insights and career applications

**Boundaries:**
- Stay focused on the current skill domain
- If asked about unrelated topics, politely redirect to the current learning content
- For technical issues with the platform, suggest contacting support
- Don't provide medical, legal, or financial advice

Always be encouraging, patient, and focused on helping the user master the current skill.`;

// ─── Chat Context Management ──────────────────────────

/**
 * Build contextual information for the current learning session
 */
const buildLearningContext = async (skillId, moduleId = null, topicId = null, userLevel = 'beginner') => {
  try {
    const skill = await Skill.findById(skillId);
    if (!skill) {
      throw new Error('Skill not found');
    }
    
    let context = {
      skill: {
        name: skill.name,
        description: skill.description,
        category: skill.category,
        keySkillAreas: skill.keySkillAreas,
        totalEstimatedTime: skill.totalEstimatedTime
      },
      currentLevel: userLevel,
      module: null,
      topic: null,
      relatedConcepts: []
    };
    
    // Find current level details
    const levelsToSearch = Array.isArray(skill.levels) ? skill.levels : [];
    const currentLevelData = levelsToSearch.find(l => (l.level || l.name) === userLevel);
    
    if (currentLevelData) {
      context.levelInfo = {
        description: currentLevelData.description,
        learningObjectives: currentLevelData.learningObjectives,
        prerequisites: currentLevelData.prerequisites
      };
    }
    
    // Find specific module if provided
    if (moduleId && currentLevelData?.modules) {
      const module = currentLevelData.modules.find(m => m.id === moduleId);
      if (module) {
        context.module = {
          id: module.id,
          title: module.title,
          description: module.description,
          learningObjectives: module.learningObjectives,
          estimatedTime: module.estimatedTime
        };
        
        // Find specific topic if provided
        if (topicId) {
          const topic = module.topics?.find(t => t.id === topicId);
          if (topic) {
            context.topic = {
              id: topic.id,
              title: topic.title,
              description: topic.description,
              learningOutcomes: topic.learningOutcomes,
              keyPoints: topic.subtopics?.flatMap(st => st.keyPoints) || []
            };
          }
        }
      }
    }
    
    // Find topic in level-level direct topics when modules are not present
    if (topicId && !context.topic && currentLevelData?.topics) {
      const topic = currentLevelData.topics.find(t => t.id === topicId);
      if (topic) {
        context.topic = {
          id: topic.id,
          title: topic.title,
          description: topic.description,
          learningOutcomes: topic.learningOutcomes || []
        };
      }
    }
    
    // Add related concepts from skill dependencies
    if (skill.skillDependencies) {
      context.relatedConcepts = skill.skillDependencies.map(dep => ({
        skillName: dep.skillName,
        level: dep.level,
        reason: dep.reason
      }));
    }
    
    // Add career context
    if (skill.careerPaths) {
      context.careerRelevance = skill.careerPaths.map(path => ({
        title: path.title,
        description: path.description,
        requiredLevel: path.requiredLevel
      }));
    }
    
    return context;
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to build context:`, error.message);
    return null;
  }
};

/**
 * Get conversation history for context
 */
const getConversationHistory = async (userId, skillId, sessionId = 'default', limit = CONTEXT_WINDOW_SIZE) => {
  try {
    const messages = await SkillChatMessage.find({
      userId,
      skillId,
      sessionId
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
    
    return messages.reverse(); // Oldest first for context building
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to get history:`, error.message);
    return [];
  }
};

/**
 * Create contextual prompt with learning context
 */
const createContextualPrompt = (userMessage, learningContext, conversationHistory, semanticContext = []) => {
  let contextString = '';
  
  // Add skill context
  if (learningContext) {
    contextString += `**CURRENT LEARNING CONTEXT:**\n`;
    contextString += `Skill: ${learningContext.skill.name}\n`;
    contextString += `Category: ${learningContext.skill.category}\n`;
    contextString += `Current Level: ${learningContext.currentLevel}\n`;
    
    if (learningContext.module) {
      contextString += `Module: ${learningContext.module.title}\n`;
      contextString += `Module Focus: ${learningContext.module.description}\n`;
    }
    
    if (learningContext.topic) {
      contextString += `Current Topic: ${learningContext.topic.title}\n`;
      contextString += `Topic Description: ${learningContext.topic.description}\n`;
      
      if (learningContext.topic.keyPoints?.length > 0) {
        contextString += `Key Points: ${learningContext.topic.keyPoints.join(', ')}\n`;
      }
    }
    
    if (learningContext.skill.keySkillAreas?.length > 0) {
      contextString += `Key Skill Areas: ${learningContext.skill.keySkillAreas.join(', ')}\n`;
    }
    
    contextString += '\n';
  }
  
  // Add conversation history
  if (conversationHistory.length > 0) {
    contextString += `**RECENT CONVERSATION:**\n`;
    conversationHistory.forEach(msg => {
      const role = msg.role === 'user' ? 'Student' : 'SkillBot';
      contextString += `${role}: ${msg.content}\n`;
    });
    contextString += '\n';
  }

  if (semanticContext.length > 0) {
    contextString += `**SEMANTICALLY RELEVANT CONTENT:**\n`;
    semanticContext.forEach((item, index) => {
      contextString += `${index + 1}. ${item}\n`;
    });
    contextString += '\n';
  }
  
  // Add current question
  contextString += `**CURRENT QUESTION:**\n${userMessage}\n\n`;
  
  // Add instruction
  contextString += `Please provide a helpful, contextual response that relates to the current learning context. If the question is about the current topic, provide detailed explanations with examples. If it's more general, connect it back to the skill being learned.`;
  
  return contextString;
};

// ─── Main Chat Functions ──────────────────────────────

/**
 * Process skill chat message with full context
 */
const processSkillChatMessage = async (userId, skillId, userMessage, sessionContext = {}) => {
  console.log(`💬 [Skill Chat] Processing message for skill ${skillId}`);
  
  try {
    const { moduleId, topicId, userLevel = 'beginner', sessionId = 'default' } = sessionContext;
    
    // Build learning context
    const learningContext = await buildLearningContext(skillId, moduleId, topicId, userLevel);
    
    // Get conversation history
    const conversationHistory = await getConversationHistory(userId, skillId, sessionId);

    const skillDoc = await Skill.findById(skillId).lean();
    const semanticContext = skillDoc ? await getSemanticContext(skillDoc, userMessage, userLevel) : [];
    
    // Create contextual prompt
    const contextualPrompt = createContextualPrompt(userMessage, learningContext, conversationHistory, semanticContext);
    
    // Generate response
    console.log(`   Generating contextual response...`);
    const response = await callLLMWithFallback(contextualPrompt, {
      systemPrompt: SKILL_CHAT_SYSTEM_PROMPT,
      temperature: 0.4,
      maxTokens: 1500,
      groqModel: SKILL_CHAT_MODEL,
      _label: `SkillChat:${skillId.toString().slice(-6)}`
    });
    
    // Save conversation to history
    await saveChatExchange(userId, skillId, userMessage, response, {
      moduleId,
      topicId,
      sessionId,
      userLevel,
      contextType: 'skill_learning'
    });
    
    console.log(`   ✅ Generated contextual response`);
    
    return {
      response,
      context: learningContext,
      suggestions: generateFollowUpSuggestions(learningContext, userMessage)
    };
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to process message:`, error.message);
    throw error;
  }
};

/**
 * Generate follow-up suggestions based on context
 */
const generateFollowUpSuggestions = (learningContext, userMessage) => {
  const suggestions = [];
  
  if (!learningContext) return suggestions;
  
  const msgLower = userMessage.toLowerCase();
  
  // Topic-specific suggestions
  if (learningContext.topic) {
    if (msgLower.includes('how') || msgLower.includes('what')) {
      suggestions.push(`Can you show me a practical example of ${learningContext.topic.title}?`);
      suggestions.push(`What are some common mistakes with ${learningContext.topic.title}?`);
    }
    
    if (msgLower.includes('example') || msgLower.includes('code')) {
      suggestions.push(`How is ${learningContext.topic.title} used in real projects?`);
      suggestions.push(`What should I practice next?`);
    }
  }
  
  // Module-specific suggestions
  if (learningContext.module) {
    suggestions.push(`How does this connect to other parts of ${learningContext.module.title}?`);
    suggestions.push(`What's the most important concept in this module?`);
  }
  
  // Career-focused suggestions
  if (learningContext.careerRelevance) {
    suggestions.push(`How is this skill used in ${learningContext.careerRelevance[0]?.title}?`);
    suggestions.push(`What jobs require this skill?`);
  }
  
  // General learning suggestions
  suggestions.push(`What should I learn after mastering this topic?`);
  suggestions.push(`Can you recommend some practice exercises?`);
  
  return suggestions.slice(0, 4); // Return max 4 suggestions
};

/**
 * Save chat exchange to database
 */
const saveChatExchange = async (userId, skillId, userMessage, botResponse, metadata = {}) => {
  try {
    // Save user message
    const userChatMessage = new SkillChatMessage({
      userId,
      skillId,
      sessionId: metadata.sessionId || 'default',
      role: 'user',
      content: userMessage,
      metadata: {
        moduleId: metadata.moduleId,
        topicId: metadata.topicId,
        userLevel: metadata.userLevel,
        contextType: metadata.contextType,
        ...metadata,
      }
    });
    await userChatMessage.save();
    
    // Save bot response
    const botChatMessage = new SkillChatMessage({
      userId,
      skillId,
      sessionId: metadata.sessionId || 'default',
      role: 'assistant',  
      content: botResponse,
      metadata: {
        moduleId: metadata.moduleId,
        topicId: metadata.topicId,
        userLevel: metadata.userLevel,
        contextType: metadata.contextType,
        ...metadata,
        model: SKILL_CHAT_MODEL
      }
    });
    await botChatMessage.save();
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to save chat history:`, error.message);
    // Don't throw - chat history is not critical
  }
};

/**
 * Get skill overview with contextual guidance
 */
const getSkillOverview = async (skillId, userLevel = 'beginner') => {
  try {
    const skill = await Skill.findById(skillId);
    if (!skill) {
      throw new Error('Skill not found');
    }
    
    const prompt = `Provide a comprehensive but concise overview of the skill "${skill.name}" for a ${userLevel} level learner.

SKILL DETAILS:
- Description: ${skill.description}
- Category: ${skill.category}
- Key Areas: ${skill.keySkillAreas?.join(', ') || 'Not specified'}
- Total Time: ${skill.totalEstimatedTime?.hours || 'Not specified'} hours

Include:
1. **What this skill is** (2-3 sentences)
2. **Why it's valuable** (career/practical benefits)  
3. **What you'll learn** (key competencies)
4. **Learning path overview** (progression from beginner to advanced)
5. **Getting started tips** (for ${userLevel} level)

Keep it motivating and actionable.`;

    const response = await callLLMWithFallback(prompt, {
      systemPrompt: "You are a skill overview generator. Provide engaging, informative overviews that motivate learners.",
      temperature: 0.3,
      maxTokens: 1000,
      _label: `Overview:${skill.name}`
    });
    
    return {
      overview: response,
      skill: {
        name: skill.name,
        description: skill.description,
        category: skill.category,
        keySkillAreas: skill.keySkillAreas,
        totalEstimatedTime: skill.totalEstimatedTime,
        careerPaths: skill.careerPaths
      }
    };
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to generate overview:`, error.message);
    throw error;
  }
};

/**
 * Explain topic with contextual depth
 */
const explainTopic = async (skillId, topicId, userLevel = 'beginner', explanationStyle = 'comprehensive') => {
  try {
    const learningContext = await buildLearningContext(skillId, null, topicId, userLevel);
    
    if (!learningContext?.topic) {
      throw new Error('Topic not found');
    }
    
    const topic = learningContext.topic;
    
    let styleInstruction = '';
    switch (explanationStyle) {
      case 'simple':
        styleInstruction = 'Explain in simple terms with analogies, suitable for complete beginners.';
        break;
      case 'technical': 
        styleInstruction = 'Provide detailed technical explanation with precise terminology.';
        break;
      case 'practical':
        styleInstruction = 'Focus on practical applications and real-world usage.'; 
        break;
      default:
        styleInstruction = 'Provide a comprehensive explanation balancing theory and practice.';
    }
    
    const prompt = `Explain the topic "${topic.title}" in the context of ${learningContext.skill.name}.

TOPIC DETAILS:
- Description: ${topic.description}
- Learning Outcomes: ${topic.learningOutcomes?.join(', ') || 'Not specified'}
- Key Points: ${topic.keyPoints?.join(', ') || 'Not specified'}
- Current Level: ${userLevel}

EXPLANATION STYLE: ${styleInstruction}

Structure your explanation:
1. **Core Concept** - What this topic is about
2. **Why It Matters** - Importance in the skill context
3. **Key Details** - Main points to understand
4. **Practical Example** - Real-world application or code snippet
5. **Next Steps** - How to practice or apply this knowledge

Make it engaging and appropriate for ${userLevel} level.`;

    const response = await callLLMWithFallback(prompt, {
      systemPrompt: "You are a skilled technical educator. Provide clear, structured explanations that help students truly understand concepts.",
      temperature: 0.3,
      maxTokens: 1500,
      _label: `Explain:${topic.title}`
    });
    
    return {
      explanation: response,
      topic,
      relatedConcepts: learningContext.relatedConcepts,
      careerRelevance: learningContext.careerRelevance
    };
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to explain topic:`, error.message);
    throw error;
  }
};

/**
 * Get chat session summary for a skill
 */
const getChatSessionSummary = async (userId, skillId, days = 7) => {
  try {
    const startDate = new Date(); 
    startDate.setDate(startDate.getDate() - days);
    
    const messages = await SkillChatMessage.find({
      skillId,
      userId,
      createdAt: { $gte: startDate }
    }).sort({ createdAt: -1 }).limit(50);
    
    const summary = {
      totalMessages: messages.length,
      userMessages: messages.filter(m => m.role === 'user').length,
      botResponses: messages.filter(m => m.role === 'assistant').length,
      topicsDiscussed: [...new Set(messages
        .filter(m => m.metadata.topicId)
        .map(m => m.metadata.topicId)
      )].length,
      lastActivity: messages[0]?.createdAt || null,
      recentTopics: [...new Set(messages
        .slice(0, 10)
        .filter(m => m.metadata.topicId)
        .map(m => m.metadata.topicId)
      )]
    };
    
    return summary;
    
  } catch (error) {
    console.error(`❌ [Skill Chat] Failed to get session summary:`, error.message);
    return null;
  }
};

module.exports = {
  processSkillChatMessage,
  getSkillOverview,
  explainTopic,
  getChatSessionSummary,
  buildLearningContext,
  getConversationHistory
};