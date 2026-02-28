const axios = require('axios');

/**
 * Simple test for embedding service
 */
async function testSimpleEmbedding() {
  try {
    console.log('🧪 Testing simple HF embedding...');
    
    const response = await axios.post(
      'https://api-inference.huggingface.co/models/sentence-transformers/all-MiniLM-L6-v2',
      { inputs: "JavaScript programming" },
      { 
        headers: { 'Content-Type': 'application/json' },
        timeout: 15000
      }
    );

    console.log('✅ Response received:', response.data?.length ? `${response.data.length} dimensions` : response.data);
    return response.data;
    
  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
  }
}

testSimpleEmbedding();