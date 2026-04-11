# Skill Learning Module - Complete Implementation Guide

## Overview

The Skill Learning Module is a fully production-ready system that provides dynamic, AI-generated skill courses with contextual learning support. It follows NextOrbit's architectural patterns and integrates seamlessly with existing systems.

## 🌟 Key Features

### ✅ Implemented Features

1. **Multi-LLM Architecture**
   - Planner LLM: Generates high-level skill structure (Beginner → Intermediate → Advanced)
   - Builder LLM: Expands with detailed modules, topics, and tasks
   - Uses Groq (fast inference) with OpenRouter fallback

2. **Semantic Skill Search**
   - 3-layer search: Exact match → Embedding generation → Vector search
   - Similarity thresholds prevent duplicate skill creation
   - Automatic alias generation and matching

3. **Comprehensive Content Structure**
   - Structured levels with estimated time
   - Detailed modules with learning objectives
   - Topics with subtopics, key points, and tasks
   - Real-world applications and career path connections

4. **Resource Integration**
   - Automatic YouTube video fetching (educational channels prioritized)
   - Official documentation links (trusted domains)
   - Tutorial resources from verified sources
   - Background enrichment for all topics

5. **AI Chat Integration**
   - Contextual responses based on current skill/module/topic
   - Conversation history per user session
   - Follow-up suggestions and career relevance
   - Semantic retrieval for enhanced context

6. **Progress Tracking & Analytics**
   - Granular progress tracking (topic/module/level completion)
   - Time estimates and remaining time calculations
   - Learning milestones and achievement tracking
   - Comprehensive analytics dashboard

7. **Certificate Integration**
   - Automatic certificate eligibility detection
   - Integrates with existing certificate system
   - Completion validation across all levels

## 🏗️ Architecture

```
Frontend Request
      ↓
Routes (skills.js)
      ↓
Controllers (skillLearningController.js)
      ↓
Services Layer:
├── skillLearningService.js (Multi-LLM generation)
├── skillSemanticSearchService.js (Search & matching)
├── skillResourceService.js (YouTube, docs, tutorials)
├── skillChatService.js (Contextual AI assistance)
└── roadmapLLMService.js (LLM provider abstraction)
      ↓
Utilities:
├── embeddingService.js (Vector generation)
└── stringSimilarity.js (Text matching)
      ↓
Models:
├── Skill.js (Enhanced with LLM fields)
├── SkillEnrollment.js (Progress tracking)
└── ChatMessage.js (Conversation history)
```

## 🚀 Setup Instructions

### 1. Run Migration Script

```bash
cd backend
node scripts/migrateSkillLearning.js
```

This will:
- Add new fields to existing skills
- Generate embeddings for semantic search
- Create necessary database indexes
- Ensure backward compatibility

### 2. Environment Configuration

Add these environment variables:

```env
# LLM Configuration (required)
GROQ_API_KEY=your_groq_api_key
OPENROUTER_API_KEY=your_openrouter_api_key

# Skill Learning Models (optional - defaults provided)
SKILL_PLANNER_MODEL=llama-3.3-70b-versatile
SKILL_BUILDER_MODEL=meta-llama/llama-4-scout-17b-16e-instruct
SKILL_CHAT_MODEL=llama-3.3-70b-versatile

# Resource Integration (optional)
YOUTUBE_API_KEY=your_youtube_api_key

# Embedding Service (required for semantic search)
OPENAI_API_KEY=your_openai_api_key
```

### 3. Database Setup

For advanced semantic search, create vector search index in MongoDB Atlas:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "intentVector",
      "numDimensions": 1536,
      "similarity": "cosine"
    }
  ]
}
```

Name the index: `skill_vector_index`

## 📋 API Endpoints

### Core Skill Analysis & Generation

#### Analyze Skill Request
```http
POST /api/skills/analyze
Authorization: Bearer <token>

{
  "skillName": "Python Machine Learning",
  "similarityThreshold": 0.80,
  "forceNew": false,
  "targetLevel": "intermediate",
  "timeConstraint": {
    "maxHours": 60,
    "preferredPace": "moderate"
  }
}
```

**Response Types:**
- `EXISTING`: Skill already exists, returns existing data
- `AMBIGUOUS`: Multiple similar skills found, user chooses
- `GENERATED`: New skill generated via multi-LLM pipeline

#### Create Generated Skill
```http
POST /api/skills/create-generated
Authorization: Bearer <token>

{
  "skillData": {
    "name": "Advanced Python ML",
    "description": "Comprehensive ML with Python",
    "levels": [...], // Full LLM-generated structure
    // ... other generated fields
  },
  "generationMetadata": {
    "plannerModel": "llama-3.3-70b-versatile",
    "builderModel": "llama-4-scout-17b-16e-instruct"
  }
}
```

#### Search Skills
```http
POST /api/skills/search
Authorization: Bearer <token>

{
  "query": "machine learning python",
  "threshold": 0.75
}
```

### Enhanced Enrollment & Details

#### Enhanced Enrollment
```http
POST /api/skills/{skillId}/enroll-enhanced
Authorization: Bearer <token>

{
  "targetLevel": "beginner",
  "learningGoals": ["Get ML job", "Build ML projects"],
  "timeCommitment": {
    "hoursPerWeek": 10,
    "preferredDays": ["monday", "wednesday", "friday"]
  }
}
```

#### Get Detailed Skill
```http
GET /api/skills/{skillId}/detailed
Authorization: Bearer <token>
```

Returns comprehensive skill data including:
- Full skill structure with modules/topics
- User enrollment status and progress
- AI-generated skill overview
- Progress statistics and analytics

### Content Enrichment & Resources

#### Get Enriched Topic
```http
GET /api/skills/{skillId}/topics/{topicId}/enriched?forceRefresh=false
Authorization: Bearer <token>
```

Returns topic with:
- Detailed explanations and key takeaways
- Code examples (where applicable)
- YouTube videos (educational channels)
- Official documentation links
- Tutorial resources

#### Enrich Skill Resources
```http
POST /api/skills/{skillId}/enrich-resources
Authorization: Bearer <token>
```

Batch enrichment for entire skill (all topics).

### AI Chat Integration

#### Skill Chat
```http
POST /api/skills/{skillId}/chat
Authorization: Bearer <token>

{
  "message": "Can you explain neural networks in simple terms?",
  "moduleId": "ml-module-3",
  "topicId": "neural-networks-intro",
  "userLevel": "intermediate"
}
```

Returns:
- Contextual AI response
- Current learning context
- Follow-up suggestions

#### Topic Explanation
```http
POST /api/skills/{skillId}/topics/{topicId}/explain
Authorization: Bearer <token>

{
  "userLevel": "beginner",
  "explanationStyle": "comprehensive" // "simple" | "technical" | "practical"
}
```

### Progress Tracking & Analytics

#### Update Progress
```http
POST /api/skills/{skillId}/progress/update
Authorization: Bearer <token>

{
  "level": "beginner",
  "topicId": "python-basics-variables",
  "moduleId": "fundamentals-module",
  "completed": true,
  "timeSpent": 45,
  "notes": "Completed all exercises"
}
```

#### Get Learning Analytics
```http
GET /api/skills/{skillId}/analytics
Authorization: Bearer <token>
```

Returns comprehensive analytics including:
- Progress breakdown by level/module/topic
- Time tracking and estimates
- Learning milestones and achievements
- Chat activity summary
- Certificate eligibility status

## 🔧 Integration Points

### With Existing Systems

1. **Certificate System**: Auto-generates certificates when all levels completed
2. **User Progress**: Integrates with existing user learning progress tracking
3. **Content Generator**: Uses existing content enrichment for topic expansion
4. **LLM Provider**: Leverages existing roadmapLLMService abstraction
5. **Embedding Service**: Uses existing embedding utilities for semantic search
6. **Chat System**: Extends existing ChatMessage model for conversation history

### Current Data Model (Development Phase)

- Skill learning uses a single source of truth: `levels`
- Legacy `roadmap` duplication is intentionally removed to avoid storing the same curriculum twice
- Frontend and backend endpoints now consume module/topic data from `levels` only
- Existing development data should be regenerated or migrated to `levels` format

## 🎯 Usage Examples

### Generate New Skill

```javascript
// Frontend usage example
const analyzeSkill = async (skillName) => {
  const response = await apiClient.post('/skills/analyze', {
    skillName,
    similarityThreshold: 0.80,
    timeConstraint: { maxHours: 40 }
  });
  
  if (response.data.data.status === 'GENERATED') {
    // Create the skill
    const createResponse = await apiClient.post('/skills/create-generated', {
      skillData: response.data.data.skill,
      generationMetadata: response.data.data.validation
    });
    
    return createResponse.data.data;
  } else if (response.data.data.status === 'EXISTING') {
    // Use existing skill
    return response.data.data.skill;
  }
  // Handle AMBIGUOUS case - show options to user
};
```

### Enroll and Start Learning

```javascript
const startLearning = async (skillId) => {
  // Enhanced enrollment
  const enrollment = await apiClient.post(`/skills/${skillId}/enroll-enhanced`, {
    targetLevel: 'beginner',
    learningGoals: ['Master fundamentals', 'Build projects']
  });
  
  // Get detailed skill info with progress
  const skillDetails = await apiClient.get(`/skills/${skillId}/detailed`);
  
  // Start with skill overview
  const overview = await apiClient.get(`/skills/${skillId}/overview?userLevel=beginner`);
  
  return { enrollment, skillDetails, overview };
};
```

### Interactive Learning with Chat

```javascript
const interactiveLesson = async (skillId, topicId) => {
  // Get enriched topic content
  const topic = await apiClient.get(`/skills/${skillId}/topics/${topicId}/enriched`);
  
  // Get AI explanation
  const explanation = await apiClient.post(`/skills/${skillId}/topics/${topicId}/explain`, {
    userLevel: 'beginner',
    explanationStyle: 'comprehensive'  
  });
  
  // Ask follow-up question
  const chatResponse = await apiClient.post(`/skills/${skillId}/chat`, {
    message: 'Can you show me a practical example?',
    topicId: topicId,
    userLevel: 'beginner'
  });
  
  return { topic, explanation, chatResponse };
};
```

## 🔍 Testing

### Manual Testing

1. **Skill Analysis**:
   ```bash
   curl -X POST http://localhost:5000/api/skills/analyze \
   -H "Authorization: Bearer YOUR_TOKEN" \
   -H "Content-Type: application/json" \
   -d '{"skillName": "React Advanced Patterns", "forceNew": false}'
   ```

2. **Skill Chat**:
   ```bash
   curl -X POST http://localhost:5000/api/skills/SKILL_ID/chat \
   -H "Authorization: Bearer YOUR_TOKEN" \
   -H "Content-Type: application/json" \
   -d '{"message": "What are React hooks?", "userLevel": "beginner"}'
   ```

### Automated Testing

The system includes comprehensive error handling and validation:
- Zod schema validation for all inputs
- LLM retry mechanisms with fallbacks
- Graceful degradation when services unavailable
- Background resource enrichment (non-blocking)

## 📊 Performance Considerations

### Optimizations Implemented

1. **Caching**: Generated skills cached in database
2. **Background Processing**: Resource enrichment runs asynchronously
3. **Rate Limiting**: Token bucket rate limiters for LLM calls
4. **Indexing**: Optimized database indexes for fast queries
5. **Fallbacks**: Multiple LLM providers for reliability

### Monitoring

Monitor these metrics:
- Skill generation success/failure rates
- LLM response times and costs
- Resource enrichment completion rates
- Chat response quality and user satisfaction
- Database query performance

## 🔐 Security & Privacy

- All endpoints require authentication
- User can only access own enrollments and progress
- Chat conversations stored with user consent
- No sensitive data in LLM prompts
- Rate limiting prevents abuse

## 🚀 Future Enhancements

Possible extensions:
1. **Quiz System**: Auto-generated quizzes per topic
2. **Project Builder**: AI-generated practice projects
3. **Peer Learning**: Study groups and collaboration
4. **Advanced Analytics**: Learning path optimization
5. **Integration**: Connect with job boards, certification providers

---

## 💡 Quick Start

1. Run migration: `node scripts/migrateSkillLearning.js`
2. Set environment variables (at minimum: `GROQ_API_KEY`, `OPENAI_API_KEY`)
3. Test skill analysis: `POST /api/skills/analyze {"skillName": "Python Basics"}`
4. Create your first AI-generated skill!
5. Test chat integration within the skill learning flow

The system is designed to be production-ready while maintaining complete backward compatibility with your existing skill system. All new features are additive and won't disrupt current functionality.