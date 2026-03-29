const axios = require('axios');
require('dotenv').config();

/**
 * Embedding Generation Service
 * Uses Hugging Face Inference API with BAAI/bge-small-en-v1.5
 * 
 * This model produces 384-dimensional embeddings optimized for semantic similarity
 * Performance: ~50ms per request, suitable for real-time applications
 * Uses your HF_TOKEN for reliable access
 */

const HF_API_URL = 'https://router.huggingface.co/hf-inference/models/BAAI/bge-small-en-v1.5';
const HF_TOKEN = process.env.HF_TOKEN;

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

  if (!HF_TOKEN) {
    throw new Error('Missing HF_TOKEN in environment variables');
  }

  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const normalizedText = text.toLowerCase().trim();
      
      if (attempt === 1) {
        console.log(`🧠 [HF Embedding] Generating vector for: "${normalizedText}"`);
      } else {
        console.log(`🔄 [HF Embedding] Retry ${attempt}/${maxRetries} for: "${normalizedText}"`);
      }

      const response = await axios.post(
        HF_API_URL,
        { inputs: normalizedText },
        {
          headers: {
            'Authorization': `Bearer ${HF_TOKEN}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      );

      let embedding = response.data;
      
      // Handle different response formats
      if (Array.isArray(embedding) && Array.isArray(embedding[0])) {
        embedding = embedding[0]; 
      }

      // Validate embedding structure
      if (!Array.isArray(embedding) || embedding.length === 0) {
        throw new Error('Invalid embedding response: expected non-empty array');
      }

      // all-MiniLM-L6-v2 produces 384-dimensional vectors
      if (embedding.length !== 384) {
        console.warn(`⚠️ [HF Embedding] Unexpected dimension: ${embedding.length} (expected 384)`);
      }

      console.log(`✅ [HF Embedding] Generated ${embedding.length}-dimensional vector`);
      return embedding;

    } catch (error) {
      lastError = error;
      
      // Log the error
      if (error.response) {
        const status = error.response.status;
        const message = error.response.data?.error || JSON.stringify(error.response.data);
        console.error(`❌ [HF Embedding] Attempt ${attempt}/${maxRetries} failed (${status}): ${message}`);
      } else {
        console.error(`❌ [HF Embedding] Attempt ${attempt}/${maxRetries} failed: ${error.message}`);
      }

      // If this was the last attempt, throw the error
      if (attempt === maxRetries) {
        if (error.response) {
          const status = error.response.status;
          const message = error.response.data?.error || JSON.stringify(error.response.data);
          throw new Error(`HF API error after ${maxRetries} retries (${status}): ${message}`);
        } else {
          throw new Error(`Embedding generation failed after ${maxRetries} retries: ${error.message}`);
        }
      }

      // Wait before retrying (exponential backoff)
      const waitTime = retryDelay * attempt;
      console.log(`⏳ [HF Embedding] Waiting ${waitTime}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  // This should never be reached, but just in case
  throw lastError || new Error('Embedding generation failed');
}
/**
 * Generate embeddings in batch (processes texts sequentially)
 * Note: HF API processes one at a time, but this function handles multiple texts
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

  console.log(`🧠 [HF Embedding Batch] Generating vectors for ${texts.length} texts`);
  
  const embeddings = [];
  
  for (let i = 0; i < texts.length; i++) {
    try {
      const embedding = await generateEmbedding(texts[i], maxRetries, retryDelay);
      embeddings.push(embedding);
      
      // Small delay between requests to respect rate limits
      if (i < texts.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    } catch (error) {
      console.error(`❌ [HF Embedding Batch] Failed on text ${i + 1}: ${error.message}`);
      throw error;
    }
  }

  console.log(`✅ [HF Embedding Batch] Generated ${embeddings.length} vectors`);
  return embeddings;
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
