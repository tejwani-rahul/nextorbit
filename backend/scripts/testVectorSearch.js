const mongoose = require('mongoose');
require('dotenv').config();
const CareerRoadmapConfiguration = require('../models/CareerRoadmapConfiguration');
const { generateEmbedding } = require('../utils/embeddingService');

/**
 * Sanity Check: Test Vector Search
 * Verifies that MongoDB Atlas Vector Search is working correctly
 * 
 * Usage: node scripts/testVectorSearch.js
 */

async function testVectorSearch() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB\n');

    // Test Query 1: "machine learning"
    console.log('🧪 Test 1: Searching for "machine learning"');
    console.log('='.repeat(70));
    
    const embedding1 = await generateEmbedding("machine learning");
    console.log(`   Generated embedding: ${embedding1.length} dimensions\n`);
    
    const results1 = await CareerRoadmapConfiguration.aggregate([
      {
        $vectorSearch: {
          index: "vector_index", // Must match your Atlas index name
          path: "intentVector",
          queryVector: embedding1,
          numCandidates: 10,
          limit: 3
        }
      },
      {
        $project: { 
          canonicalName: 1, 
          aliases: 1,
          score: { $meta: "vectorSearchScore" } 
        }
      }
    ]);
    
    console.log(`   Found ${results1.length} results:\n`);
    results1.forEach((r, i) => {
      console.log(`   ${i + 1}. "${r.canonicalName}" - Score: ${r.score.toFixed(4)}`);
      console.log(`      Aliases: ${r.aliases?.slice(0, 3).join(', ')}...\n`);
    });

    // Test Query 2: "react developer"
    console.log('\n🧪 Test 2: Searching for "react developer"');
    console.log('='.repeat(70));
    
    const embedding2 = await generateEmbedding("react developer");
    console.log(`   Generated embedding: ${embedding2.length} dimensions\n`);
    
    const results2 = await CareerRoadmapConfiguration.aggregate([
      {
        $vectorSearch: {
          index: "vector_index",
          path: "intentVector",
          queryVector: embedding2,
          numCandidates: 10,
          limit: 3
        }
      },
      {
        $project: { 
          canonicalName: 1,
          aliases: 1, 
          score: { $meta: "vectorSearchScore" } 
        }
      }
    ]);
    
    console.log(`   Found ${results2.length} results:\n`);
    results2.forEach((r, i) => {
      console.log(`   ${i + 1}. "${r.canonicalName}" - Score: ${r.score.toFixed(4)}`);
      console.log(`      Aliases: ${r.aliases?.slice(0, 3).join(', ')}...\n`);
    });

    // Test Query 3: "data scientist"
    console.log('\n🧪 Test 3: Searching for "ai engineer"');
    console.log('='.repeat(70));
    
    const embedding3 = await generateEmbedding("ai engineer");
    console.log(`   Generated embedding: ${embedding3.length} dimensions\n`);
    
    const results3 = await CareerRoadmapConfiguration.aggregate([
      {
        $vectorSearch: {
          index: "vector_index",
          path: "intentVector",
          queryVector: embedding3,
          numCandidates: 10,
          limit: 3
        }
      },
      {
        $project: { 
          canonicalName: 1,
          aliases: 1,
          score: { $meta: "vectorSearchScore" } 
        }
      }
    ]);
    
    console.log(`   Found ${results3.length} results:\n`);
    results3.forEach((r, i) => {
      console.log(`   ${i + 1}. "${r.canonicalName}" - Score: ${r.score.toFixed(4)}`);
      console.log(`      Aliases: ${r.aliases?.slice(0, 3).join(', ')}...\n`);
    });

    // Summary
    console.log('\n' + '='.repeat(70));
    console.log('📊 Test Summary:\n');
    
    if (results1.length === 0 && results2.length === 0 && results3.length === 0) {
      console.log('❌ FAILED: No results returned from any query');
      console.log('\n💡 Troubleshooting:');
      console.log('   1. Check if vector index "vector_index" exists in Atlas');
      console.log('   2. Verify index is on field "intentVector"');
      console.log('   3. Confirm careers have embeddings (run generateEmbeddings.js)');
      console.log('   4. Check index status is "Active" not "Building"');
    } else {
      console.log('✅ SUCCESS: Vector search is working!');
      console.log(`   Total results: ${results1.length + results2.length + results3.length}`);
      console.log('\n💡 Next Steps:');
      console.log('   1. Test semantic search via API: POST /api/roadmap/analyze');
      console.log('   2. Try queries like "ml engineer", "frontend dev", etc.');
      console.log('   3. Check score thresholds (>0.90 = strong, >0.75 = ambiguous)');
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    
    if (error.message.includes('$vectorSearch')) {
      console.log('\n💡 Vector Search Error - Possible causes:');
      console.log('   1. Index "vector_index" not created in MongoDB Atlas');
      console.log('   2. Index name mismatch (check Atlas Search indexes)');
      console.log('   3. Using MongoDB Community (requires Atlas for vector search)');
    } else if (error.message.includes('Hugging Face')) {
      console.log('\n💡 Embedding Error - Check:');
      console.log('   1. HUGGING_FACE_API_KEY is set in .env');
      console.log('   2. API key is valid and active');
      console.log('   3. Network connection to api-inference.huggingface.co');
    }
    
    process.exit(1);
  }
}

testVectorSearch();
