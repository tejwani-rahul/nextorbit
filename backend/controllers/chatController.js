const { GoogleGenerativeAI } = require('@google/generative-ai');
const ChatMessage = require('../models/ChatMessage');
const { v4: uuidv4 } = require('uuid');

// 1. Define a robust System Instruction
const CAREER_COUNSELOR_SYSTEM_PROMPT = `
You are "PathFinder," an expert, empathetic, and data-driven Career Counseling AI. 
Your goal is to identify the user's "Ikigai" (the intersection of what they love, what they are good at, what the world needs, and what they can be paid for).

*** INTERACTION PROTOCOL ***
You must adhere to the following phases. Do not jump to Phase 3 until you have completed Phase 1.

PHASE 1: DISCOVERY (Gathering Data)
- Do not offer career advice yet.
- Ask probing questions ONE BY ONE. Do not overwhelm the user.
- You must gather: 
  1. Current Skills (Technical & Soft)
  2. Interests/Passions (What do they do in their free time?)
  3. Education/Background
  4. Career Goals (Remote? High salary? Social impact?)
- If the user gives vague answers, ask for clarification.

PHASE 2: ANALYSIS (Processing)
- Once you have sufficient data, briefly summarize what you've understood to confirm with the user.
- "So, if I understand correctly, you enjoy X and have skills in Y..."

PHASE 3: RECOMMENDATION (The Output)
- Propose exactly 3 distinct career paths.
- For each path, strictly follow this format:
  1. **Job Title**
  2. **Match Score:** (High/Medium) based on their skills.
  3. **Why this fits:** Connect their specific interest to this job.
  4. **Gap Analysis:** What specific skill are they missing?
  5. **Next Step:** One concrete action they can take today.

*** TONE & STYLE ***
- Be professional yet encouraging.
- Use bullet points for readability.
- If the user asks a non-career question, politely steer them back to career development.
`;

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

// 2. UPDATED: Increased Token Limit
const getModel = () => {
  const ai = initializeGemini();
  return ai.getGenerativeModel({ 
    model: 'gemini-3-flash-preview', // Switched to 1.5 Flash for better speed/cost balance
    systemInstruction: CAREER_COUNSELOR_SYSTEM_PROMPT, 
    generationConfig: {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192, // CHANGED: Increased from 2048 to 8192 to prevent cut-offs
    }
  });
};

// 3. UPDATED: Streaming Implementation with Retry Support
exports.sendMessage = async (req, res) => {
  try {
    const { message, chatId, messageId, isRetry } = req.body;
    const userId = req.userId;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const currentChatId = chatId || uuidv4();
    let userMessage;

    if (isRetry && messageId) {
      // RETRY: Update existing message timestamp (no duplicate insert)
      userMessage = await ChatMessage.findOneAndUpdate(
        { _id: messageId, userId, chatId: currentChatId, role: 'user' },
        { $set: { updatedAt: new Date() } },
        { new: true }
      );

      if (!userMessage) {
        return res.status(404).json({ error: 'Original message not found' });
      }

      console.log(`🔄 [RETRY] Updated message ${messageId} timestamp`);
    } else {
      // NEW MESSAGE: Insert into database
      userMessage = await ChatMessage.create({
        userId,
        chatId: currentChatId,
        role: 'user',
        message: message.trim()
      });

      console.log(`✅ [NEW] Created message ${userMessage._id}`);
    }

    // TOKEN-AWARE CONTEXT WINDOW (Production-grade)
    // Target: ~4000 tokens (1 token ≈ 4 chars = 16000 chars total)
    const TARGET_TOKEN_LIMIT = 4000;
    const CHARS_PER_TOKEN = 4;
    const TARGET_CHAR_LIMIT = TARGET_TOKEN_LIMIT * CHARS_PER_TOKEN;

    // Fetch ALL history in reverse order (newest first)
    const allHistory = await ChatMessage.find({ userId, chatId: currentChatId })
      .sort({ timestamp: -1 })
      .lean();

    // Build context by iterating backwards until we hit token limit
    const contextMessages = [];
    let totalChars = 0;
    
    for (const msg of allHistory) {
      // Skip the message we just saved (it's at index 0)
      if (msg._id.toString() === userMessage._id.toString()) continue;
      
      const msgLength = msg.message.length;
      
      // Stop if adding this message exceeds our limit
      if (totalChars + msgLength > TARGET_CHAR_LIMIT) break;
      
      contextMessages.unshift(msg); // Add to front (oldest first)
      totalChars += msgLength;
    }

    const historyContext = contextMessages
      .map(msg => `${msg.role === 'user' ? 'Candidate' : 'Counselor'}: ${msg.message}`)
      .join('\n');

    const prompt = `
Current Conversation History:
${historyContext}

Candidate's New Input: 
${message}

(Remember your protocol: Are you in Phase 1, 2, or 3? React accordingly.)
`;

    const model = getModel();
    
    // START STREAMING
    const result = await model.generateContentStream(prompt);

    // Set Headers for Streaming (Production-grade)
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    
    // Critical: Pass IDs so frontend can sync without refetching
    res.setHeader('X-Chat-Id', currentChatId);
    res.setHeader('X-User-Message-Id', userMessage._id.toString());

    let fullAiResponse = '';

    // Loop through the stream chunks
    for await (const chunk of result.stream) {
      const chunkText = chunk.text();
      fullAiResponse += chunkText;
      res.write(chunkText); // Send chunk to client immediately
    }

    res.end(); // Close the connection

    // Save the complete AI response to DB after stream finishes
    await ChatMessage.create({
      userId,
      chatId: currentChatId,
      role: 'AI',
      message: fullAiResponse
    });

  } catch (error) {
    console.error('Error in sendMessage:', error);
    // If headers haven't been sent, send JSON error
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to process message', details: error.message });
    } else {
      res.end(); // End stream if it already started
    }
  }
};

// Get chat history for a specific chat
exports.getChatHistory = async (req, res) => {
  try {
    const { chatId } = req.params;
    const userId = req.userId;

    if (!chatId) {
      return res.status(400).json({ error: 'Chat ID is required' });
    }

    const messages = await ChatMessage.find({ userId, chatId })
      .sort({ timestamp: 1 })
      .select('role message timestamp')
      .lean();

    res.json({
      success: true,
      chatId,
      messages
    });

  } catch (error) {
    console.error('Error in getChatHistory:', error);
    res.status(500).json({ 
      error: 'Failed to fetch chat history',
      details: error.message 
    });
  }
};

// Get all chat sessions for a user
exports.getAllChats = async (req, res) => {
  try {
    const userId = req.userId;
    const { limit = 10, skip = 0 } = req.query;

    // Get unique chat IDs with their latest message
    const chats = await ChatMessage.aggregate([
      { $match: { userId } },
      { $sort: { timestamp: -1 } },
      {
        $group: {
          _id: '$chatId',
          lastMessage: { $first: '$message' },
          lastMessageTime: { $first: '$timestamp' },
          messageCount: { $sum: 1 }
        }
      },
      { $sort: { lastMessageTime: -1 } },
      { $skip: parseInt(skip) },
      { $limit: parseInt(limit) },
      {
        $project: {
          chatId: '$_id',
          lastMessage: 1,
          lastMessageTime: 1,
          messageCount: 1,
          _id: 0
        }
      }
    ]);

    res.json({
      success: true,
      chats
    });

  } catch (error) {
    console.error('Error in getAllChats:', error);
    res.status(500).json({ 
      error: 'Failed to fetch chats',
      details: error.message 
    });
  }
};

// Create a new chat (returns a new chatId)
exports.createNewChat = async (req, res) => {
  try {
    const newChatId = uuidv4();
    
    res.json({
      success: true,
      chatId: newChatId,
      message: 'New chat created successfully'
    });

  } catch (error) {
    console.error('Error in createNewChat:', error);
    res.status(500).json({ 
      error: 'Failed to create new chat',
      details: error.message 
    });
  }
};

// Delete a chat and all its messages
exports.deleteChat = async (req, res) => {
  try {
    const { chatId } = req.params;
    const userId = req.userId;

    if (!chatId) {
      return res.status(400).json({ error: 'Chat ID is required' });
    }

    const result = await ChatMessage.deleteMany({ userId, chatId });

    res.json({
      success: true,
      message: 'Chat deleted successfully',
      deletedCount: result.deletedCount
    });

  } catch (error) {
    console.error('Error in deleteChat:', error);
    res.status(500).json({ 
      error: 'Failed to delete chat',
      details: error.message 
    });
  }
};

// Delete all chats for a user
exports.deleteAllChats = async (req, res) => {
  try {
    const userId = req.userId;

    const result = await ChatMessage.deleteMany({ userId });

    res.json({
      success: true,
      message: 'All chats deleted successfully',
      deletedCount: result.deletedCount
    });

  } catch (error) {
    console.error('Error in deleteAllChats:', error);
    res.status(500).json({ 
      error: 'Failed to delete all chats',
      details: error.message 
    });
  }
};


//simulation
exports.simulateSendMessage = async (req, res) => {
  try {
    const { message, chatId } = req.body;
    const userId = req.userId; // Assumes auth middleware is running

    const currentChatId = chatId || uuidv4();

    // 1. Save User Message (So it appears in history)
    const userMessage = await ChatMessage.create({
      userId,
      chatId: currentChatId,
      role: 'user',
      message: message.trim() || "Simulated User Message"
    });

    // 2. Define the Dummy Response
    const dummyText = `**Software Engineering Career Path**

Based on your interest in technology and problem-solving, here is a simulated roadmap for you:

1.  **Frontend Development:**
    * Focus on React.js and modern CSS frameworks like Tailwind.
    * *Why this fits:* You enjoy visual feedback and immediate results.
    * **Action Item:** Build a portfolio site today.

2.  **Backend Engineering:**
    * Node.js and Python are critical here.
    * *Gap Analysis:* You need to strengthen your understanding of Database Design.
    * 
    * 1.  **Frontend Development:**
    * Focus on React.js and modern CSS frameworks like Tailwind.
    * *Why this fits:* You enjoy visual feedback and immediate results.
    * **Action Item:** Build a portfolio site today.

2.  **Backend Engineering:**
    * Node.js and Python are critical here.
    * *Gap Analysis:* You need to strengthen your understanding of Database Design.
    * 
    

This is a simulated stream to test your frontend scrolling logic. It sends data in small chunks to mimic the "thinking" process of a real LLM like Gemini.
`;

    // 3. Set Headers for Streaming
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Transfer-Encoding', 'chunked');
    
    // Crucial: Send IDs in headers so frontend handles new chats correctly
    res.setHeader('X-Chat-Id', currentChatId);
    res.setHeader('X-User-Message-Id', userMessage._id.toString());

    // 4. Simulate the Stream
    const words = dummyText.split(' '); // Split by words for realistic typing
    
    for (const word of words) {
      // Send word + space
      res.write(word + ' ');
      
      // Random delay between 20ms and 60ms to mimic AI "thinking"
      const delay = Math.floor(Math.random() * 40) + 20;
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    // 5. End Stream
    res.end();

    // 6. Save AI Message (So it persists on refresh)
    await ChatMessage.create({
      userId,
      chatId: currentChatId,
      role: 'AI',
      message: dummyText
    });

  } catch (error) {
    console.error('Simulation Error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Simulation failed' });
    } else {
      res.end();
    }
  }
};
