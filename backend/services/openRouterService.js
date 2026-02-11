const axios = require('axios');

/**
 * OpenRouter LLM Service
 * Supports multiple LLM providers through OpenRouter API
 * Compatible models: GPT-4, Claude, Llama, Mixtral, etc.
 */

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Build OpenRouter API request payload
 * @param {string} prompt - The full prompt including context
 * @param {object} options - Configuration options
 * @returns {object} API request payload
 */
function buildRequestPayload(prompt, options = {}) {
  const {
    systemPrompt = '',
    model = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
    temperature = 0.5,
    maxTokens = 8192,
  } = options;

  const messages = [];

  // Add system message if provided
  if (systemPrompt) {
    messages.push({
      role: 'system',
      content: systemPrompt
    });
  }

  // Add user prompt
  messages.push({
    role: 'user',
    content: prompt
  });

  return {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: true, // Always use streaming for consistency
  };
}

/**
 * Generate streaming response from OpenRouter
 * @param {string} prompt - The full prompt including context
 * @param {object} options - Configuration options
 * @param {string} options.systemPrompt - System instruction for the AI
 * @param {string} options.model - Model to use (e.g., 'openai/gpt-4o-mini')
 * @returns {AsyncGenerator} Stream of text chunks
 */
async function* generateStreamingResponse(prompt, options = {}) {
  try {
    if (!process.env.OPENROUTER_API_KEY) {
      throw new Error('OPENROUTER_API_KEY is not set in environment variables');
    }

    const payload = buildRequestPayload(prompt, options);

    const response = await axios.post(OPENROUTER_API_URL, payload, {
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
        'X-Title': process.env.OPENROUTER_SITE_NAME || 'NextOrbit',
      },
      responseType: 'stream'
    });

    // Process the streaming response
    for await (const chunk of response.data) {
      const lines = chunk.toString().split('\n').filter(line => line.trim() !== '');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6); // Remove 'data: ' prefix
          
          if (data === '[DONE]') {
            return; // End of stream
          }

          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content;
            
            if (content) {
              yield content;
            }
          } catch (parseError) {
            // Skip invalid JSON chunks
            continue;
          }
        }
      }
    }
  } catch (error) {
    console.error('❌ OpenRouter Service Error:', error.response?.data || error.message);
    throw new Error(`OpenRouter API Error: ${error.response?.data?.error?.message || error.message}`);
  }
}

/**
 * Generate complete (non-streaming) response from OpenRouter
 * @param {string} prompt - The full prompt including context
 * @param {object} options - Configuration options
 * @returns {Promise<string>} Complete AI response
 */
async function generateResponse(prompt, options = {}) {
  try {
    if (!process.env.OPENROUTER_API_KEY) {
      throw new Error('OPENROUTER_API_KEY is not set in environment variables');
    }

    const payload = {
      ...buildRequestPayload(prompt, options),
      stream: false // Disable streaming for complete response
    };

    const response = await axios.post(OPENROUTER_API_URL, payload, {
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
        'X-Title': process.env.OPENROUTER_SITE_NAME || 'NextOrbit',
      }
    });

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('❌ OpenRouter Service Error:', error.response?.data || error.message);
    throw new Error(`OpenRouter API Error: ${error.response?.data?.error?.message || error.message}`);
  }
}

/**
 * Get list of available models from OpenRouter
 * @returns {Promise<Array>} List of available models
 */
async function getAvailableModels() {
  try {
    if (!process.env.OPENROUTER_API_KEY) {
      throw new Error('OPENROUTER_API_KEY is not set');
    }

    const response = await axios.get('https://openrouter.ai/api/v1/models', {
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
      }
    });

    return response.data.data;
  } catch (error) {
    console.error('❌ Failed to fetch OpenRouter models:', error.message);
    return [];
  }
}

module.exports = {
  generateStreamingResponse,
  generateResponse,
  getAvailableModels,
  providerName: 'openrouter'
};
