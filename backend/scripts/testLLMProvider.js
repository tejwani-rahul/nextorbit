/**
 * LLM Provider Test Script
 * 
 * Run this to verify your LLM provider setup
 * Usage: node scripts/testLLMProvider.js
 */

require('dotenv').config();
const { generateLLMResponse, getCurrentProvider } = require('../services/llmProvider');

async function testProvider() {
  console.log('\n🧪 Testing LLM Provider Setup\n');
  console.log('================================');
  
  // Check environment variables
  console.log('\n📋 Configuration:');
  console.log(`   LLM_PROVIDER: ${process.env.LLM_PROVIDER || 'gemini (default)'}`);
  console.log(`   Active Provider: ${getCurrentProvider()}`);
  
  if (getCurrentProvider() === 'gemini') {
    console.log(`   GEMINI_API_KEY: ${process.env.GEMINI_API_KEY ? '✅ Set' : '❌ Missing'}`);
  } else if (getCurrentProvider() === 'openrouter') {
    console.log(`   OPENROUTER_API_KEY: ${process.env.OPENROUTER_API_KEY ? '✅ Set' : '❌ Missing'}`);
    console.log(`   OPENROUTER_MODEL: ${process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini (default)'}`);
  }
  
  // Test streaming
  console.log('\n🚀 Testing Streaming Response...\n');
  
  const testPrompt = 'Say "Hello! The LLM provider is working correctly." in one sentence.';
  
  try {
    let response = '';
    const startTime = Date.now();
    
    process.stdout.write('   Response: ');
    
    for await (const chunk of generateLLMResponse(testPrompt, {
      systemPrompt: 'You are a helpful assistant.'
    })) {
      response += chunk;
      process.stdout.write(chunk);
    }
    
    const duration = Date.now() - startTime;
    
    console.log(`\n\n✅ Success!`);
    console.log(`   Duration: ${duration}ms`);
    console.log(`   Response Length: ${response.length} characters`);
    console.log(`   Provider: ${getCurrentProvider()}`);
    
  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`);
    console.error('\nTroubleshooting:');
    
    if (error.message.includes('GEMINI_API_KEY')) {
      console.error('   1. Add GEMINI_API_KEY to your .env file');
      console.error('   2. Get key from: https://makersuite.google.com/app/apikey');
    } else if (error.message.includes('OPENROUTER_API_KEY')) {
      console.error('   1. Add OPENROUTER_API_KEY to your .env file');
      console.error('   2. Get key from: https://openrouter.ai/keys');
      console.error('   3. Ensure you have credits: https://openrouter.ai/credits');
    } else {
      console.error(`   ${error.stack}`);
    }
  }
  
  console.log('\n================================\n');
}

// Run test
testProvider();
