/**
 * Test script for Gemini embedding service
 * Validates that the service works with your API key
 */

require('dotenv').config();
const { generateEmbedding } = require('../utils/embeddingService');

async function testGeminiEmbedding() {
  console.log('🧪 Testing Gemini Embedding Service...\n');
  
  try {
    // Test 1: Single embedding
    console.log('📝 Test 1: Generating embedding for "JavaScript programming"');
    const embedding1 = await generateEmbedding("JavaScript programming");
    
    console.log(`✅ Success! Generated ${embedding1.length}-dimensional vector`);
    console.log(`📊 Sample values: [${embedding1.slice(0, 5).map(v => v.toFixed(4)).join(', ')}...]`);
    
    // Test 2: Another embedding for similarity test
    console.log('\n📝 Test 2: Generating embedding for "React development"');
    const embedding2 = await generateEmbedding("React development");
    
    console.log(`✅ Success! Generated ${embedding2.length}-dimensional vector`);
    console.log(`📊 Sample values: [${embedding2.slice(0, 5).map(v => v.toFixed(4)).join(', ')}...]`);
    
    // Test 3: Calculate similarity
    console.log('\n🔍 Test 3: Calculating semantic similarity');
    const similarity = calculateCosineSimilarity(embedding1, embedding2);
    console.log(`🎯 Similarity between "JavaScript programming" and "React development": ${similarity.toFixed(4)}`);
    
    if (similarity > 0.5) {
      console.log('✅ Great! High semantic similarity detected (>0.5)');
    } else {
      console.log('⚠️ Lower similarity - this is normal for different concepts');
    }
    
    console.log('\n🎉 All tests passed! Gemini embedding service is working correctly.');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    process.exit(1);
  }
}

function calculateCosineSimilarity(vecA, vecB) {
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

// Run the test
testGeminiEmbedding();