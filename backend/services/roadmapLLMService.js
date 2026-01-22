const axios = require('axios');

/**
 * Roadmap LLM Service
 * Dedicated service for career roadmap generation using OpenRouter
 * Separate from existing llmProvider to avoid conflicts
 */

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Call OpenRouter LLM for roadmap generation
 * @param {string} prompt - The prompt to send
 * @param {object} options - Additional options
 * @returns {Promise<string>} LLM response
 */
async function callRoadmapLLM(prompt, options = {}) {
  const {
    systemPrompt = 'You are a career roadmap architect. Provide responses in valid JSON format only.',
    model = process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
    temperature = 0.7,
    maxTokens = 4000
  } = options;

  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  try {
    console.log(`🤖 [RoadmapLLM] Calling ${model}...`);

    const response = await axios.post(
      OPENROUTER_API_URL,
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt }
        ],
        temperature,
        max_tokens: maxTokens,
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
          'X-Title': process.env.OPENROUTER_SITE_NAME || 'NextOrbit',
        },
        timeout: 30000 // 30 second timeout
      }
    );

    const content = response.data.choices[0].message.content;
    console.log('✅ [RoadmapLLM] Response received');
    
    return content;

  } catch (error) {
    console.error('❌ [RoadmapLLM] Error:', error.message);
    
    if (error.response) {
      console.error('API Error Details:', error.response.data);
      throw new Error(`LLM API Error: ${error.response.data.error?.message || 'Unknown error'}`);
    }
    
    if (error.code === 'ECONNABORTED') {
      throw new Error('LLM request timed out. Please try again.');
    }
    
    throw new Error(`Failed to call LLM: ${error.message}`);
  }
}

/**
 * Parse JSON from LLM response
 * Handles markdown code blocks and extracts valid JSON
 * @param {string} content - LLM response content
 * @returns {object} Parsed JSON object
 */
function parseJSONResponse(content) {
  try {
    // Remove markdown code blocks if present
    let cleaned = content.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }

    // Extract JSON object if surrounded by text
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleaned = jsonMatch[0];
    }

    return JSON.parse(cleaned);
  } catch (error) {
    console.error('❌ [RoadmapLLM] JSON parse error:', error.message);
    console.error('Content:', content.substring(0, 200));
    throw new Error('Failed to parse LLM response as JSON');
  }
}

module.exports = {
  callRoadmapLLM,
  parseJSONResponse
};
