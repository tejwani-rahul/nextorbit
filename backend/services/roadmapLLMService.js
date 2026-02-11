const axios = require('axios');
// Optional: const { jsonrepair } = require('jsonrepair'); 

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
// BEST FREE MODELS (Ranked by Logic & JSON Adherence)
// 1. Llama 3.3 70B: Excellent reasoning, follows instructions perfectly.
// 2. Gemma 3 27B: Very smart, high context.
// 3. Hermes 405B: Huge knowledge, but can be slow.
const DEFAULT_MODEL = "meta-llama/llama-3.3-70b-instruct:free"; 

async function callRoadmapLLM(prompt, options = {}, retries = 3, delay = 5000) {
  const {
    systemPrompt = 'You are a career roadmap architect. Output strict JSON only.',
    model = "nousresearch/hermes-3-llama-3.1-405b:free" || DEFAULT_MODEL, 
    temperature = 0.2, 
    maxTokens = 4000 
  } = options;

  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  try {
    console.log(`🤖 [RoadmapLLM] Calling ${model}...`);
    
    // Header setup for OpenRouter tracking
    const headers = {
      'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
      'X-Title': process.env.OPENROUTER_SITE_NAME || 'NextOrbit',
    };

    const payload = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature,
      max_tokens: maxTokens,
      // "json_object" is safe for Llama 3.3 and Gemma 2/3. 
      // If using DeepSeek, set this to false as it conflicts with <think> tags.
      response_format: { type: "json_object" } 
    };

    const response = await axios.post(OPENROUTER_API_URL, payload, { headers, timeout: 120000 }); // 2 min timeout for free tier queues

    if (!response.data || !response.data.choices || response.data.choices.length === 0) {
      throw new Error('Empty response from LLM Provider');
    }

    const content = response.data.choices[0].message.content;
    if (!content) throw new Error('LLM returned empty string');

    return content;

  } catch (error) {
    // RATE LIMIT HANDLING (429)
    if (error.response && error.response.status === 429 && retries > 0) {
      console.log(`⚠️ [RoadmapLLM] Rate limit (429). Retrying in ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
      return callRoadmapLLM(prompt, options, retries - 1, delay * 2);
    }
    console.error(`❌ [RoadmapLLM] Error: ${error.message}`);
    throw error;
  }
}


const DEFAULT_GROQ_MODEL = "moonshotai/kimi-k2-instruct-090"; // Groq's best free model for structured output and reasoning

/**
 * Call Groq API (Ultra-fast inference, ideal for real-time generation)
 */
async function callRoadmapLLMGroq(prompt, options = {}, retries = 3, delay = 2000) {
  const {
    systemPrompt = 'You are a career roadmap architect. Output strict JSON only.',
    model = DEFAULT_GROQ_MODEL, 
    temperature = 0.2, // Groq models can be flighty; keep temp low for JSON
    maxTokens = 8000 
  } = options;

  if (!process.env.GROQ_API_KEY) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  try {
    console.log(`⚡ [RoadmapLLM] Calling Groq (${model})...`);
    
    const headers = {
      'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json'
    };

    const payload = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature,
      max_tokens: maxTokens,
      // Groq supports JSON mode specifically for Llama 3 models
      response_format: { type: "json_object" },
      stream: false
    };

    const response = await axios.post(GROQ_API_URL, payload, { headers, timeout: 30000 }); // Groq is fast, 30s is plenty

    if (!response.data?.choices?.[0]?.message?.content) {
      throw new Error('Empty response from Groq');
    }

    return response.data.choices[0].message.content;

  } catch (error) {
    // RATE LIMIT HANDLING (429) - Groq has strict TPM/RPM limits on free tier
    if (error.response && error.response.status === 429 && retries > 0) {
      // Groq provides a "retry-after" header usually
      const retryAfter = error.response.headers['retry-after'] 
        ? parseInt(error.response.headers['retry-after']) * 1000 
        : delay;

      console.warn(`⚠️ [RoadmapLLM] Groq Rate Limit. Retrying in ${retryAfter}ms...`);
      
      await new Promise(r => setTimeout(r, retryAfter));
      return callRoadmapLLMGroq(prompt, options, retries - 1, delay * 2); // Exponential backoff
    }

    // Context Length Error (400)
    if (error.response && error.response.status === 400) {
      console.error(`❌ [RoadmapLLM] Groq Context/Bad Request Error:`, error.response.data);
    }

    console.error(`❌ [RoadmapLLM] Groq Error: ${error.message}`);
    throw error;
  }
}





function parseJSONResponse(content) {
  try {
    if (!content) throw new Error('Cannot parse empty content');

    let cleaned = content;

    // 1. REMOVE DEEPSEEK <think> TAGS (Crucial for free R1 models)
    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/g, '');

    // 2. Remove Markdown ```json wrappers
    const markdownMatch = cleaned.match(/```json\s*([\s\S]*?)\s*```/) || cleaned.match(/```\s*([\s\S]*?)\s*```/);
    if (markdownMatch) cleaned = markdownMatch[1];

    // 3. Find outermost braces
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    // 4. Parse
    return JSON.parse(cleaned);

  } catch (error) {
    console.error('❌ [RoadmapLLM] JSON Parse Failed. Raw content length:', content.length);
    // Optional: Return null or empty object if you want to fail gracefully in the generator
    throw new Error('Invalid JSON received from LLM');
  }
}

module.exports = { callRoadmapLLM, callRoadmapLLMGroq, parseJSONResponse };