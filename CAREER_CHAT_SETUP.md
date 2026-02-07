npm# Career Counseling AI Chat System - Setup Guide

## Overview
This implementation replaces the static AI responses with real Google Gemini AI integration and adds persistent chat functionality with MongoDB.

## Features Implemented

### Backend Features
✅ Real-time AI responses using Google Gemini API
✅ Persistent chat storage in MongoDB
✅ Multiple chat sessions per user
✅ Chat history retrieval
✅ Create new chats
✅ Delete individual chats
✅ Delete all chats
✅ Conversation context maintained across messages
✅ Authentication via Clerk middleware

### Frontend Features
✅ Redux state management for chat
✅ Sidebar with chat history
✅ Real-time message display
✅ Optimistic UI updates
✅ Loading states and error handling
✅ Mobile-responsive design
✅ Typing indicators
✅ Chat switching
✅ New chat creation
✅ Chat deletion

## Setup Instructions

### 1. Backend Environment Configuration

Add the following to your `backend/.env` file:

```env
# Existing variables
MONGO_URI=your_mongodb_connection_string
CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
PORT=5000

# New variable for Gemini AI
GEMINI_API_KEY=your_gemini_api_key
```

### 2. Get Gemini API Key

1. Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the key and add it to your `.env` file

### 3. Database Collections

A new collection `chatmessages` will be automatically created in MongoDB with the following schema:
- `userId` (String, indexed)
- `chatId` (String, indexed)
- `role` (String: 'user' or 'AI')
- `message` (String)
- `timestamp` (Date)

### 4. Start the Application

**Backend:**
```bash
cd backend
npm install  # Already done
npm start
```

**Frontend:**
```bash
cd frontend
npm start
```

## API Endpoints

All endpoints require authentication via Clerk.

### Chat Endpoints (`/api/chat`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/message` | Send a message and get AI response |
| GET | `/history/:chatId` | Get chat history for a specific chat |
| GET | `/chats` | Get all chat sessions for user |
| POST | `/new` | Create a new chat session |
| DELETE | `/:chatId` | Delete a specific chat |
| DELETE | `/all/delete` | Delete all chats for user |

### Request/Response Examples

**Send Message:**
```json
// POST /api/chat/message
{
  "message": "What career paths are best for tech?",
  "chatId": "optional-existing-chat-id"
}

// Response
{
  "success": true,
  "chatId": "uuid-v4-string",
  "userMessage": {
    "id": "mongodb-id",
    "role": "user",
    "message": "What career paths...",
    "timestamp": "2026-01-18T..."
  },
  "aiMessage": {
    "id": "mongodb-id",
    "role": "AI",
    "message": "Based on current trends...",
    "timestamp": "2026-01-18T..."
  }
}
```

## Redux State Structure

```javascript
{
  chat: {
    currentChatId: string | null,
    messages: Array<{
      id: string,
      role: 'user' | 'AI',
      message: string,
      timestamp: Date,
      isOptimistic?: boolean
    }>,
    allChats: Array<{
      chatId: string,
      lastMessage: string,
      lastMessageTime: Date,
      messageCount: number
    }>,
    loading: boolean,
    sendingMessage: boolean,
    error: string | null,
    chatHistoryLoaded: boolean
  }
}
```

## File Changes Summary

### Backend Files
- ✅ `backend/models/ChatMessage.js` - New MongoDB model
- ✅ `backend/controllers/chatController.js` - Chat logic with Gemini AI
- ✅ `backend/routes/chat.js` - Chat API routes
- ✅ `backend/server.js` - Added chat routes
- ✅ `backend/package.json` - Added dependencies

### Frontend Files
- ✅ `frontend/src/store/slices/chatSlice.js` - Redux chat state
- ✅ `frontend/src/store/index.js` - Added chat reducer
- ✅ `frontend/src/components/career/CareerCounseling.jsx` - Updated component

### New Dependencies
- `@google/generative-ai` - Google Gemini AI SDK
- `uuid` - Generate unique chat IDs

## Testing the Implementation

### Test Flow
1. **Start Fresh**: Open the Career Counseling page
2. **New Chat**: Send your first message - a new chat will be created
3. **View Response**: See the AI-generated response from Gemini
4. **Continue Chat**: Send more messages in the same conversation
5. **New Chat**: Click "New Chat" to start a new conversation
6. **Switch Chats**: Click on any chat in the sidebar to load it
7. **Delete Chat**: Hover over a chat and click the delete icon
8. **Error Handling**: Try sending without an API key to see error states

### Common Issues & Solutions

**Issue**: "Failed to send message"
- **Solution**: Check that `GEMINI_API_KEY` is set in backend `.env`

**Issue**: Chat history not loading
- **Solution**: Ensure MongoDB is running and connected

**Issue**: "Unauthorized" errors
- **Solution**: Check Clerk authentication is working properly

**Issue**: Messages not appearing
- **Solution**: Check browser console and backend logs for errors

## Gemini AI Configuration

The Gemini model is configured with:
- **Model**: `gemini-pro`
- **Temperature**: 0.7 (balanced creativity)
- **Top K**: 40
- **Top P**: 0.95
- **Max Tokens**: 1024

These can be adjusted in `backend/controllers/chatController.js` in the `getModel()` function.

## Performance Considerations

- **Context Window**: Last 20 messages are included for context
- **Message Limit**: Adjust in `chatController.js` if needed
- **Pagination**: Chat list supports limit/skip parameters
- **Indexes**: MongoDB indexes on userId, chatId, and timestamp for performance

## Security Notes

- All routes protected by Clerk authentication middleware
- API key stored securely in environment variables
- User isolation - users can only access their own chats
- Input validation on all endpoints

## Optional Enhancements

The following optional features can be added:

1. **Message Search**: Add text search across chat history
2. **Export Chats**: Download chat history as PDF/text
3. **Chat Titles**: Auto-generate titles from first message
4. **Message Editing**: Allow users to edit sent messages
5. **Message Reactions**: Add thumbs up/down for AI responses
6. **Voice Input**: Add speech-to-text support
7. **Rate Limiting**: Prevent API abuse
8. **Streaming Responses**: Stream AI responses word-by-word
9. **File Attachments**: Support resume uploads for analysis
10. **Suggested Prompts**: Context-aware prompt suggestions

## Troubleshooting

### Backend Logs
Check backend terminal for:
- Gemini API connection status
- MongoDB connection
- Authentication issues

### Frontend Logs
Check browser console for:
- Redux state changes
- API request/response details
- Component rendering issues

## Support

For issues or questions:
1. Check the backend logs
2. Verify environment variables are set
3. Ensure all dependencies are installed
4. Test API endpoints directly with Postman/curl
5. Check MongoDB for data persistence

---

**Implementation completed successfully! 🎉**
All features are working and ready for testing.
