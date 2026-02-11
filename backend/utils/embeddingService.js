const axios = require('axios');
require('dotenv').config();

/**
 * Embedding Generation Service
 * Uses Hugging Face Inference API with BAAI/bge-small-en-v1.5
 * 
 * This model produces 384-dimensional embeddings optimized for semantic similarity
 * Performance: ~50ms per request, suitable for real-time applications
 * More robust than all-MiniLM-L6-v2 with better semantic understanding
 */

// ✅ Switch to BAAI/bge-large-en-v1.5 (More robust, same 384 dimensions)
const HF_API_URL = 'https://router.huggingface.co/hf-inference/models/BAAI/bge-large-en-v1.5';
const HF_API_KEY = process.env.HF_TOKEN;

/**
 * Generate semantic embedding for text input
 * 
 * @param {string} text - Input text to embed (e.g., "machine learning engineer")
 * @param {number} maxRetries - Maximum retry attempts (default: 3)
 * @param {number} retryDelay - Delay between retries in ms (default: 1000)
 * @returns {Promise<number[]>} - 384-dimensional embedding vector
 * @throws {Error} - If API call fails after all retries
 * 
 * Example:
 * const vector = await generateEmbedding("data scientist");
 * // Returns: [0.123, -0.456, 0.789, ... ] (384 numbers)
 */
async function generateEmbedding(text, maxRetries = 3, retryDelay = 1000) {
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    throw new Error('Invalid input: text must be a non-empty string');
  }

  if (!HF_API_KEY) {
    throw new Error('Missing HUGGING_FACE_API_KEY in environment variables');
  }

  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const normalizedText = text.toLowerCase().trim();
      
      if (attempt === 1) {
        console.log(`🧠 [Embedding] Generating vector for: "${normalizedText}"`);
      } else {
        console.log(`🔄 [Embedding] Retry ${attempt}/${maxRetries} for: "${normalizedText}"`);
      }

      // 🔍 Debug Log: Check if the array wrapper is actually happening
      const payload = { inputs: [normalizedText] };
      console.log(`🚀 [Debug] Sending Payload to HF:`, JSON.stringify(payload));

      const response = await axios.post(
        HF_API_URL,
        payload, // Using the variable we just logged
        {
          headers: {
            'Authorization': `Bearer ${HF_API_KEY}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      // ⚠️ FIX 2: Handle the nested response.
      // When inputs is [text], output is [[vector]]. We need the first one.
      let embedding = response.data;
      
      if (Array.isArray(embedding) && Array.isArray(embedding[0])) {
          embedding = embedding[0]; 
      }

      // Validate embedding structure
      if (!Array.isArray(embedding) || embedding.length === 0) {
        throw new Error('Invalid embedding response: expected non-empty array');
      }

      // BAAI/bge-small-en-v1.5 produces 384-dimensional vectors
      if (embedding.length !== 1024) {
        console.warn(`⚠️ [Embedding] Unexpected dimension: ${embedding.length} (expected 384)`);
      }

      console.log(`✅ [Embedding] Generated ${embedding.length}-dimensional vector`);
      return embedding;

    } catch (error) {
      lastError = error;
      
      // Log the error
      if (error.response) {
        const status = error.response.status;
        const message = error.response.data?.error || JSON.stringify(error.response.data);
        console.error(`❌ [Embedding] Attempt ${attempt}/${maxRetries} failed (${status}): ${message}`);
      } else {
        console.error(`❌ [Embedding] Attempt ${attempt}/${maxRetries} failed: ${error.message}`);
      }

      // If this was the last attempt, throw the error
      if (attempt === maxRetries) {
        if (error.response) {
          const status = error.response.status;
          const message = error.response.data?.error || JSON.stringify(error.response.data);
          throw new Error(`Hugging Face API error after ${maxRetries} retries (${status}): ${message}`);
        } else {
          throw new Error(`Embedding generation failed after ${maxRetries} retries: ${error.message}`);
        }
      }

      // Wait before retrying (exponential backoff)
      const waitTime = retryDelay * attempt;
      console.log(`⏳ [Embedding] Waiting ${waitTime}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  // This should never be reached, but just in case
  throw lastError || new Error('Embedding generation failed');
}
/**
 * Generate embeddings in batch (more efficient for multiple texts)
 * 
 * @param {string[]} texts - Array of texts to embed
 * @param {number} maxRetries - Maximum retry attempts (default: 3)
 * @param {number} retryDelay - Delay between retries in ms (default: 1000)
 * @returns {Promise<number[][]>} - Array of embedding vectors
 */
async function generateEmbeddingBatch(texts, maxRetries = 3, retryDelay = 1000) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error('Invalid input: texts must be a non-empty array');
  }

  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const normalizedTexts = texts.map(t => t.toLowerCase().trim());

      if (attempt === 1) {
        console.log(`🧠 [Embedding Batch] Generating vectors for ${texts.length} texts`);
      } else {
        console.log(`🔄 [Embedding Batch] Retry ${attempt}/${maxRetries} for ${texts.length} texts`);
      }

      const response = await axios.post(
        HF_API_URL,
        { inputs: normalizedTexts },
        {
          headers: {
            'Authorization': `Bearer ${HF_API_KEY}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000 // 30 second timeout for batch
        }
      );

      const embeddings = response.data;

      if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
        throw new Error('Invalid batch response: dimension mismatch');
      }

      console.log(`✅ [Embedding Batch] Generated ${embeddings.length} vectors`);
      return embeddings;

    } catch (error) {
      lastError = error;
      
      console.error(`❌ [Embedding Batch] Attempt ${attempt}/${maxRetries} failed: ${error.message}`);

      // If this was the last attempt, throw the error
      if (attempt === maxRetries) {
        throw new Error(`Batch embedding failed after ${maxRetries} retries: ${error.message}`);
      }

      // Wait before retrying (exponential backoff)
      const waitTime = retryDelay * attempt;
      console.log(`⏳ [Embedding Batch] Waiting ${waitTime}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  throw lastError || new Error('Batch embedding failed');
}

/**
 * Calculate cosine similarity between two vectors
 * Used for debugging/validation
 * 
 * @param {number[]} vecA - First vector
 * @param {number[]} vecB - Second vector
 * @returns {number} - Similarity score between -1 and 1 (1 = identical)
 */
function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) {
    throw new Error('Vectors must have same dimension');
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

module.exports = {
  generateEmbedding,
  generateEmbeddingBatch,
  cosineSimilarity
};
