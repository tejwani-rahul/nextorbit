const { GoogleGenerativeAI } = require('@google/generative-ai');

/**
 * Gemini LLM Service
 * Handles all Google Gemini API interactions
 */

let genAI = null;

const initializeGemini = () => {
  if (!genAI) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not set in environment variables');
    }
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    console.log('✅ Gemini AI initialized successfully');
  }
  return genAI;
};

const getModel = (systemPrompt) => {
  const ai = initializeGemini();
  return ai.getGenerativeModel({
    model: 'gemini-3-flash-preview',
    systemInstruction: systemPrompt,
    generationConfig: {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192,
    }
  });
};

/**
 * Generate streaming response from Gemini
 * @param {string} prompt - The full prompt including context
 * @param {object} options - Configuration options
 * @param {string} options.systemPrompt - System instruction for the AI
 * @returns {AsyncGenerator} Stream of text chunks
 */
async function* generateStreamingResponse(prompt, options = {}) {
  try {
    const { systemPrompt = '' } = options;
    
    const model = getModel(systemPrompt);
    const result = await model.generateContentStream(prompt);

    for await (const chunk of result.stream) {
      const chunkText = chunk.text();
      yield chunkText;
    }
  } catch (error) {
    console.error('❌ Gemini Service Error:', error);
    throw new Error(`Gemini API Error: ${error.message}`);
  }
}

/**
 * Generate complete (non-streaming) response from Gemini
 * @param {string} prompt - The full prompt including context
 * @param {object} options - Configuration options
 * @returns {Promise<string>} Complete AI response
 */
async function generateResponse(prompt, options = {}) {
  try {
    const { systemPrompt = '' } = options;
    
    const model = getModel(systemPrompt);
    const result = await model.generateContent(prompt);
    const response = result.response;
    
    return response.text();
  } catch (error) {
    console.error('❌ Gemini Service Error:', error);
    throw new Error(`Gemini API Error: ${error.message}`);
  }
}

module.exports = {
  generateStreamingResponse,
  generateResponse,
  providerName: 'gemini'
};
