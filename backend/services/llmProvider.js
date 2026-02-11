/**
 * LLM Provider Switcher
 * 
 * Unified interface for multiple LLM providers (Gemini, OpenRouter, etc.)
 * Provider selection is controlled by LLM_PROVIDER environment variable
 * 
 * Usage:
 *   const { generateLLMResponse } = require('../services/llmProvider');
 *   
 *   for await (const chunk of generateLLMResponse(prompt, options)) {
 *     res.write(chunk);
 *   }
 */

const geminiService = require('./geminiService');
const openRouterService = require('./openRouterService');

/**
 * Get the active LLM service based on environment variable
 * @returns {object} Active LLM service module
 */
function getActiveProvider() {
  const provider = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();

  switch (provider) {
    case 'openrouter':
      console.log('🔄 Using LLM Provider: OpenRouter');
      return openRouterService;
    
    case 'gemini':
    default:
      console.log('🔄 Using LLM Provider: Gemini');
      return geminiService;
  }
}

/**
 * Generate streaming LLM response (provider-agnostic)
 * @param {string} prompt - The full prompt including context
 * @param {object} options - Configuration options
 * @param {string} options.systemPrompt - System instruction for the AI
 * @param {string} options.model - Model identifier (for OpenRouter)
 * @returns {AsyncGenerator} Stream of text chunks
 */
async function* generateLLMResponse(prompt, options = {}) {
  const provider = getActiveProvider();
  
  try {
    yield* provider.generateStreamingResponse(prompt, options);
  } catch (error) {
    console.error(`❌ LLM Provider (${provider.providerName}) Error:`, error);
    throw error;
  }
}

/**
 * Generate complete (non-streaming) LLM response
 * @param {string} prompt - The full prompt
 * @param {object} options - Configuration options
 * @returns {Promise<string>} Complete AI response
 */
async function generateCompleteLLMResponse(prompt, options = {}) {
  const provider = getActiveProvider();
  
  try {
    return await provider.generateResponse(prompt, options);
  } catch (error) {
    console.error(`❌ LLM Provider (${provider.providerName}) Error:`, error);
    throw error;
  }
}

/**
 * Get current provider name
 * @returns {string} Provider name ('gemini' or 'openrouter')
 */
function getCurrentProvider() {
  return getActiveProvider().providerName;
}

module.exports = {
  generateLLMResponse,
  generateCompleteLLMResponse,
  getCurrentProvider
};
