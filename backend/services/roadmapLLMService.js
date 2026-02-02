const axios = require('axios');
// Optional: const { jsonrepair } = require('jsonrepair'); 

/**
 * Roadmap LLM Service
 * Dedicated service for career roadmap generation using OpenRouter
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
    // FALLBACK: Use a more stable model if Solar fails. Google Gemini Flash is very fast/stable for JSON.
    model = process.env.OPENROUTER_MODEL || "openrouter/free", 
    temperature = 0.2, // Lower temperature for more deterministic JSON
    maxTokens = 5000   // Reduced from 8000 to prevent timeout/loops
  } = options;

  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  try {
    console.log(`🤖 [RoadmapLLM] Calling ${model}...`);
    console.log(`maxTokens: ${maxTokens}, prompt length: ${prompt.length} chars, temperature: ${temperature}`);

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
        reasoning: {enabled: false},
        // ENABLE THIS: Most modern models (Gemini, Llama 3, GPT) support this and it fixes 90% of errors
        response_format: { type: "json_object" } 
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
          'X-Title': process.env.OPENROUTER_SITE_NAME || 'NextOrbit',
        },
        timeout: 90000 // 90s
      }
    );

    if (!response.data || !response.data.choices || response.data.choices.length === 0) {
      throw new Error('Empty response from LLM Provider');
    }

    const content = response.data.choices[0].message.content;
    
    // Check for empty content string specifically
    if (!content || content.trim().length === 0) {
      throw new Error('LLM returned an empty string (possible content filtering or timeout)');
    }

    console.log(`✅ [RoadmapLLM] Response received (${content.length} chars)`);
    return content;

  } catch (error) {
    console.error('❌ [RoadmapLLM] API Call Error:', error.message);
    
    // Detailed Error Logging for Debugging
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', JSON.stringify(error.response.data || {}, null, 2));
    }
    
    throw error; // Re-throw to be handled by controller
  }
}

/**
 * Parse JSON from LLM response
 * Handles markdown code blocks, conversational text, and truncation
 * @param {string} content - LLM response content
 * @returns {object} Parsed JSON object
 */
function parseJSONResponse(content) {
  try {
    if (!content) throw new Error('Cannot parse empty content');

    let cleaned = content.trim();

    // 1. Extract JSON block if wrapped in markdown code fences
    const markdownMatch = cleaned.match(/```json\s*([\s\S]*?)\s*```/) || cleaned.match(/```\s*([\s\S]*?)\s*```/);
    if (markdownMatch) {
      cleaned = markdownMatch[1];
    }

    // 2. Locate the outermost JSON object (Find first '{' and last '}')
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');

    if (firstBrace !== -1 && lastBrace !== -1) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    } else {
      throw new Error('No JSON object found in response');
    }

    // 3. Attempt Native Parse
    try {
      return JSON.parse(cleaned);
    } catch (nativeError) {
      console.warn('⚠️ [RoadmapLLM] Native JSON parse failed, attempting repair...');
      
      // 4. Attempt Repair (If jsonrepair is installed)
      try {
        const { jsonrepair } = require('jsonrepair');
        return JSON.parse(jsonrepair(cleaned));
      } catch (repairError) {
        // If repair fails or package not installed, throw original error
        throw new Error(`JSON Syntax Error: ${nativeError.message}`);
      }
    }

  } catch (error) {
    console.error('❌ [RoadmapLLM] Final Parse Error:', error.message);
    console.error('--- Raw Content Start ---');
    console.error(content.substring(0, 500)); // Log first 500 chars
    console.error('--- Raw Content End ---');
    throw new Error('Failed to parse LLM response as JSON. The model may have returned incomplete data.');
  }
}

module.exports = {
  callRoadmapLLM,
  parseJSONResponse
};