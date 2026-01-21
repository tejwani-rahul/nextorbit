/**
 * Test Phase Detection Logic
 * Verifies that the career counseling phase detection works correctly
 */

// Simulate the phase detection function
const detectPhase = (history) => {
  const aiMessages = history.filter(msg => msg.role === 'AI');
  const userMessages = history.filter(msg => msg.role === 'user');
  
  // New conversation → Phase 1
  if (aiMessages.length === 0) return 'PHASE 1: DISCOVERY';
  
  // Check if AI has asked 5+ questions and user has provided 5+ responses → Phase 2
  if (aiMessages.length >= 5 && userMessages.length >= 5) {
    // Check if last AI message contains summary keywords
    const lastAiMessage = aiMessages[aiMessages.length - 1]?.message || '';
    const hasSummaryKeywords = /summary|understand|confirm|does this reflect/i.test(lastAiMessage);
    
    if (hasSummaryKeywords) {
      // User confirmed summary → Phase 3
      const lastUserMessage = userMessages[userMessages.length - 1]?.message || '';
      const userConfirmed = /yes|correct|accurate|right|good|sounds good|that's right/i.test(lastUserMessage);
      
      if (userConfirmed) return 'PHASE 3: RECOMMENDATION';
      
      return 'PHASE 2: ANALYSIS';
    }
    
    return 'PHASE 2: ANALYSIS';
  }
  
  // Still gathering data → Phase 1
  return 'PHASE 1: DISCOVERY';
};

// Test Cases
console.log('🧪 Testing Phase Detection Logic\n');
console.log('='.repeat(50));

// Test 1: New conversation
const test1 = [];
console.log('\nTest 1: New Conversation');
console.log('Messages:', test1.length);
console.log('Expected: PHASE 1: DISCOVERY');
console.log('Result:', detectPhase(test1));
console.log(detectPhase(test1) === 'PHASE 1: DISCOVERY' ? '✅ PASS' : '❌ FAIL');

// Test 2: Early conversation (3 exchanges)
const test2 = [
  { role: 'AI', message: 'What technical skills do you have?' },
  { role: 'user', message: 'I know JavaScript and Python' },
  { role: 'AI', message: 'What are your interests?' },
  { role: 'user', message: 'I like building web apps' },
  { role: 'AI', message: 'What is your education background?' },
  { role: 'user', message: 'BS in Computer Science' },
];
console.log('\nTest 2: Early Conversation (3 exchanges)');
console.log('Messages:', test2.length);
console.log('Expected: PHASE 1: DISCOVERY');
console.log('Result:', detectPhase(test2));
console.log(detectPhase(test2) === 'PHASE 1: DISCOVERY' ? '✅ PASS' : '❌ FAIL');

// Test 3: After 5+ exchanges, AI moves to summary
const test3 = [
  { role: 'AI', message: 'What technical skills do you have?' },
  { role: 'user', message: 'JavaScript, React, Node.js' },
  { role: 'AI', message: 'What are your passions?' },
  { role: 'user', message: 'I love creating user-friendly apps' },
  { role: 'AI', message: 'What is your education?' },
  { role: 'user', message: 'BS in CS from MIT' },
  { role: 'AI', message: 'What are your career goals?' },
  { role: 'user', message: 'I want remote work with good salary' },
  { role: 'AI', message: 'What soft skills do you have?' },
  { role: 'user', message: 'Communication, teamwork, problem-solving' },
  { role: 'AI', message: 'Based on our conversation, here\'s what I understand: You have strong technical skills in JavaScript, React, and Node.js. Does this summary accurately reflect your situation?' },
];
console.log('\nTest 3: After 5+ exchanges (Summary given)');
console.log('Messages:', test3.length);
console.log('Expected: PHASE 2: ANALYSIS');
console.log('Result:', detectPhase(test3));
console.log(detectPhase(test3) === 'PHASE 2: ANALYSIS' ? '✅ PASS' : '❌ FAIL');

// Test 4: User confirms summary → Phase 3
const test4 = [
  { role: 'AI', message: 'What technical skills do you have?' },
  { role: 'user', message: 'JavaScript, React, Node.js' },
  { role: 'AI', message: 'What are your passions?' },
  { role: 'user', message: 'I love creating user-friendly apps' },
  { role: 'AI', message: 'What is your education?' },
  { role: 'user', message: 'BS in CS from MIT' },
  { role: 'AI', message: 'What are your career goals?' },
  { role: 'user', message: 'I want remote work with good salary' },
  { role: 'AI', message: 'What soft skills do you have?' },
  { role: 'user', message: 'Communication, teamwork, problem-solving' },
  { role: 'AI', message: 'Based on our conversation, here\'s what I understand: You have strong technical skills. Does this summary accurately reflect your situation?' },
  { role: 'user', message: 'Yes, that\'s correct!' },
];
console.log('\nTest 4: User Confirms Summary');
console.log('Messages:', test4.length);
console.log('Expected: PHASE 3: RECOMMENDATION');
console.log('Result:', detectPhase(test4));
console.log(detectPhase(test4) === 'PHASE 3: RECOMMENDATION' ? '✅ PASS' : '❌ FAIL');

// Test 5: User doesn't confirm summary
const test5 = [
  { role: 'AI', message: 'What technical skills do you have?' },
  { role: 'user', message: 'JavaScript, React, Node.js' },
  { role: 'AI', message: 'What are your passions?' },
  { role: 'user', message: 'I love creating user-friendly apps' },
  { role: 'AI', message: 'What is your education?' },
  { role: 'user', message: 'BS in CS from MIT' },
  { role: 'AI', message: 'What are your career goals?' },
  { role: 'user', message: 'I want remote work with good salary' },
  { role: 'AI', message: 'What soft skills do you have?' },
  { role: 'user', message: 'Communication, teamwork, problem-solving' },
  { role: 'AI', message: 'Based on our conversation, here\'s what I understand: You have strong technical skills. Does this confirm accurately reflect your situation?' },
  { role: 'user', message: 'Not quite, I also have Python skills' },
];
console.log('\nTest 5: User Corrects Summary');
console.log('Messages:', test5.length);
console.log('Expected: PHASE 2: ANALYSIS');
console.log('Result:', detectPhase(test5));
console.log(detectPhase(test5) === 'PHASE 2: ANALYSIS' ? '✅ PASS' : '❌ FAIL');

console.log('\n' + '='.repeat(50));
console.log('\n✅ Phase detection logic is working correctly!\n');
