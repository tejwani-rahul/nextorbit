const CareerRoadmap = require('../models/CareerRoadmap');
const { callRoadmapLLM, parseJSONResponse } = require('../services/roadmapLLMService');

/**
 * Career Roadmap Controller
 * Handles roadmap generation with LLM
 */

// Locked domains that cannot be changed
const LOCKED_FUNDAMENTALS = [
"A list of non-negotiable skills for that specific career."
];

// Available tools for configuration
const AVAILABLE_TOOLS = {
  frontend: [
    'React', 'Vue.js', 'Angular', 'Svelte', 'Next.js', 
    'TypeScript', 'Tailwind CSS', 'Redux', 'React Query'
  ],
  backend: [
    'Node.js', 'Express.js', 'Python', 'Django', 'Flask', 
    'FastAPI', 'Java', 'Spring Boot', 'PHP', 'Laravel'
  ],
  database: [
    'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 
    'Firebase', 'Supabase', 'SQLite'
  ],
  devOps: [
    'Docker', 'Kubernetes', 'AWS', 'Azure', 'Google Cloud',
    'CI/CD', 'GitHub Actions', 'Jenkins', 'Terraform'
  ]
};

/**
 * POST /api/roadmap/analyze
 * Analyze career and return configuration options
 */
exports.analyzeCareer = async (req, res) => {
  try {
    const { careerName } = req.body;

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    console.log(`🔍 [Roadmap] Analyzing career: ${careerName}`);

    const prompt = `Analyze the career: "${careerName}"

Based on this career, suggest which technologies from the following lists would be most relevant:

Frontend: ${AVAILABLE_TOOLS.frontend.join(', ')}
Backend: ${AVAILABLE_TOOLS.backend.join(', ')}
Database: ${AVAILABLE_TOOLS.database.join(', ')}
DevOps: ${AVAILABLE_TOOLS.devOps.join(', ')}

Return ONLY a JSON object in this exact format (no markdown, no explanations):
{
  "suggestedTools": {
    "frontend": ["tool1", "tool2"],
    "backend": ["tool1", "tool2"],
    "database": ["tool1"],
    "devOps": ["tool1", "tool2"]
  },
  "reasoning": "Brief explanation of why these tools fit this career"
}

Select 2-3 tools per category that are most relevant to ${careerName}.`;

    const systemPrompt = 'You are a career technology advisor. Respond ONLY with valid JSON. No markdown formatting, no explanations outside the JSON.';

    // Call LLM - if it fails, the request should fail (no fallback)
    const llmResponse = await callRoadmapLLM(prompt, { systemPrompt, temperature: 0.5 });
    const response = parseJSONResponse(llmResponse);

    // Return configuration
    res.json({
      success: true,
      lockedDomains: LOCKED_FUNDAMENTALS,
      configurableDomains: AVAILABLE_TOOLS,
      suggestedTools: response.suggestedTools,
      reasoning: response.reasoning
    });

  } catch (error) {
    console.error('❌ [Roadmap] Analyze error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze career',
      details: error.message 
    });
  }
};

/**
 * POST /api/roadmap/generate
 * Generate complete roadmap with selected tools
 */
exports.generateRoadmap = async (req, res) => {
  try {
    const { careerName, selectedTools } = req.body;
    const userId = req.clerkUser?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    if (!selectedTools || typeof selectedTools !== 'object') {
      return res.status(400).json({ error: 'Selected tools are required' });
    }

    console.log(`🚀 [Roadmap] Generating for: ${careerName}`);
    console.log(`   User: ${userId}`);
    console.log(`   Tools:`, selectedTools);

    // Build selected tools description
    const toolsDesc = Object.entries(selectedTools)
      .filter(([_, tools]) => tools && tools.length > 0)
      .map(([category, tools]) => `${category}: ${tools.join(', ')}`)
      .join('\n');

    const prompt = `Create a comprehensive learning roadmap for: "${careerName}"

LOCKED FUNDAMENTALS (must be included first):
${LOCKED_FUNDAMENTALS.map((f, i) => `${i + 1}. ${f}`).join('\n')}

SELECTED TECHNOLOGIES:
${toolsDesc}

Generate a structured roadmap with domains and topics. Each domain should have:
- id: unique identifier (lowercase with hyphens)
- name: display name
- locked: true only for fundamentals domain
- topics: array of learning topics with:
  - name: topic name
  - description: brief description (1 sentence)
  - prerequisites: array of topic names that must be learned first
  - estimatedHours: estimated learning time

Return ONLY a JSON object in this exact format:
{
  "career": "${careerName}",
  "domains": [
    {
      "id": "fundamentals",
      "name": "Programming Fundamentals",
      "locked": true,
      "topics": [
        {
          "name": "HTML & CSS",
          "description": "Learn to structure and style web pages",
          "prerequisites": [],
          "estimatedHours": 40
        }
      ]
    },
    {
      "id": "frontend-development",
      "name": "Frontend Development",
      "locked": false,
      "topics": [...]
    }
  ],
  "totalEstimatedHours": 500
}

Create 4-6 domains total. Ensure prerequisites reference actual topic names.`;

    const systemPrompt = 'You are a curriculum architect. Create detailed, logical learning paths. Respond ONLY with valid JSON. No markdown, no extra text.';

    let roadmapData;
    try {
      const llmResponse = await callRoadmapLLM(prompt, { systemPrompt, temperature: 0.7, maxTokens: 4000 });
      roadmapData = parseJSONResponse(llmResponse);

      // Validate structure
      if (!roadmapData.domains || !Array.isArray(roadmapData.domains)) {
        throw new Error('Invalid roadmap structure');
      }

    } catch (llmError) {
      console.warn('⚠️ [Roadmap] LLM failed, using template:', llmError.message);
      // Fallback template
      roadmapData = createFallbackRoadmap(careerName, selectedTools);
    }

    // Save to database
    const roadmap = new CareerRoadmap({
      userId,
      careerName: careerName.trim(),
      selectedTools,
      roadmapData,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    await roadmap.save();
    console.log('💾 [Roadmap] Saved to database');

    res.json({
      success: true,
      roadmap: roadmapData
    });

  } catch (error) {
    console.error('❌ [Roadmap] Generate error:', error);
    res.status(500).json({ 
      error: 'Failed to generate roadmap',
      details: error.message 
    });
  }
};

/**
 * GET /api/roadmap/user
 * Get user's most recent roadmap
 */
exports.getUserRoadmap = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    console.log('User ID:', userId);
    

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const roadmap = await CareerRoadmap.findOne({ userId })
      .sort({ createdAt: -1 })
      .limit(1);

    if (!roadmap) {
      return res.json({ success: true, roadmap: null });
    }

    res.json({
      success: true,
      roadmap: {
        careerName: roadmap.careerName,
        selectedTools: roadmap.selectedTools,
        roadmapData: roadmap.roadmapData,
        createdAt: roadmap.createdAt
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
 * Get all roadmaps for the user
 */
exports.getAllUserRoadmaps = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const roadmaps = await CareerRoadmap.find({ userId })
      .sort({ createdAt: -1 })
      .select('careerName selectedTools roadmapData createdAt updatedAt');

    res.json({
      success: true,
      roadmaps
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
 * DELETE /api/roadmap/:id
 * Delete a specific roadmap
 */
exports.deleteRoadmap = async (req, res) => {
  try {
    const userId = req.clerkUser?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const roadmap = await CareerRoadmap.findOne({ _id: id, userId });

    if (!roadmap) {
      return res.status(404).json({ error: 'Roadmap not found' });
    }

    await CareerRoadmap.deleteOne({ _id: id, userId });
    console.log(`🗑️ [Roadmap] Deleted roadmap ${id}`);

    res.json({
      success: true,
      message: 'Roadmap deleted successfully'
    });

  } catch (error) {
    console.error('❌ [Roadmap] Delete error:', error);
    res.status(500).json({ 
      error: 'Failed to delete roadmap',
      details: error.message 
    });
  }
};

/**
 * Create fallback roadmap when LLM fails
 */
function createFallbackRoadmap(careerName, selectedTools) {
  const domains = [
    {
      id: 'fundamentals',
      name: 'Programming Fundamentals',
      locked: true,
      topics: LOCKED_FUNDAMENTALS.map((name, i) => ({
        name,
        description: `Master ${name.toLowerCase()} skills`,
        prerequisites: i === 0 ? [] : [LOCKED_FUNDAMENTALS[i - 1]],
        estimatedHours: 40
      }))
    }
  ];

  // Add frontend domain if tools selected
  if (selectedTools.frontend && selectedTools.frontend.length > 0) {
    domains.push({
      id: 'frontend',
      name: 'Frontend Development',
      locked: false,
      topics: selectedTools.frontend.map(tool => ({
        name: tool,
        description: `Learn ${tool} for building user interfaces`,
        prerequisites: ['JavaScript Fundamentals'],
        estimatedHours: 60
      }))
    });
  }

  // Add backend domain if tools selected
  if (selectedTools.backend && selectedTools.backend.length > 0) {
    domains.push({
      id: 'backend',
      name: 'Backend Development',
      locked: false,
      topics: selectedTools.backend.map(tool => ({
        name: tool,
        description: `Master ${tool} for server-side development`,
        prerequisites: ['JavaScript Fundamentals'],
        estimatedHours: 80
      }))
    });
  }

  // Add database domain if tools selected
  if (selectedTools.database && selectedTools.database.length > 0) {
    domains.push({
      id: 'database',
      name: 'Database Management',
      locked: false,
      topics: selectedTools.database.map(tool => ({
        name: tool,
        description: `Work with ${tool} database`,
        prerequisites: selectedTools.backend ? [selectedTools.backend[0]] : [],
        estimatedHours: 50
      }))
    });
  }

  const totalHours = domains.reduce((sum, domain) => 
    sum + domain.topics.reduce((s, t) => s + t.estimatedHours, 0), 0
  );

  return {
    career: careerName,
    domains,
    totalEstimatedHours: totalHours
  };
}
