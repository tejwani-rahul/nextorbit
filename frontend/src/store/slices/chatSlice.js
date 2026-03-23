import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../api/axios';

// Use the same API base URL as axios
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

// Helper to get Clerk token using the same mechanism as axios
let clerkTokenGetter = null;

export const setClerkTokenGetterForChat = (getTokenFn) => {
  clerkTokenGetter = getTokenFn;
};

// Async thunks for API calls

// Send a message to AI with streaming support
export const sendMessage = createAsyncThunk(
  'chat/sendMessage',
  async ({ message, chatId, getToken }, { rejectWithValue, dispatch }) => {
    try {
      // Get Clerk token from the getToken function passed from component
      const token = await (getToken ? getToken() : clerkTokenGetter?.());
      
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      const response = await fetch(`${API_BASE_URL}/career-counseling/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message, chatId })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // Extract metadata from headers
      const newChatId = response.headers.get('X-Chat-Id');
      const userMessageId = response.headers.get('X-User-Message-Id');

      // Initialize streaming AI message
      dispatch(initStreamingMessage({ chatId: newChatId, userMessageId }));

      // Read the stream
      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        dispatch(appendStreamChunk(chunk));
      }

      // Mark streaming as complete
      dispatch(completeStreaming());

      return { chatId: newChatId, userMessageId };
    } catch (error) {
      return rejectWithValue({ error: error.message || 'Failed to send message' });
    }
  }
);

// Get chat history
export const getChatHistory = createAsyncThunk(
  'chat/getChatHistory',
  async (chatId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/career-counseling/history/${chatId}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { error: 'Failed to fetch chat history' });
    }
  }
);

// Get all chats
export const getAllChats = createAsyncThunk(
  'chat/getAllChats',
  async ({ limit = 50, skip = 0 } = {}, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/career-counseling/chats?limit=${limit}&skip=${skip}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { error: 'Failed to fetch chats' });
    }
  }
);

// Create new chat
export const createNewChat = createAsyncThunk(
  'chat/createNewChat',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post('/career-counseling/new');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { error: 'Failed to create new chat' });
    }
  }
);

// Delete chat
export const deleteChat = createAsyncThunk(
  'chat/deleteChat',
  async (chatId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.delete(`/career-counseling/${chatId}`);
      return { ...response.data, chatId };
    } catch (error) {
      return rejectWithValue(error.response?.data || { error: 'Failed to delete chat' });
    }
  }
);

// Delete all chats
export const deleteAllChats = createAsyncThunk(
  'chat/deleteAllChats',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.delete('/career-counseling/all/delete');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || { error: 'Failed to delete all chats' });
    }
  }
);

const initialState = {
  currentChatId: null,
  messages: [], // Messages for current chat
  allChats: [], // List of all chat sessions
  loading: false,
  sendingMessage: false,
  streamingMessage: false, // New: Indicates if AI is currently streaming
  error: null,
  chatHistoryLoaded: false
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    // Set current chat (NEVER clears messages - preserves during streaming)
    setCurrentChat: (state, action) => {
      state.currentChatId = action.payload;
      // DO NOT clear messages here - causes flicker during streaming
      // Messages only cleared explicitly via clearCurrentChat
    },
    // Clear current chat (ONLY place where messages are cleared)
    clearCurrentChat: (state) => {
      state.currentChatId = null;
      state.messages = [];
      state.chatHistoryLoaded = false;
    },
    // Clear error
    clearError: (state) => {
      state.error = null;
    },
    // Add optimistic message (supports both user and AI messages with status)
    addOptimisticMessage: (state, action) => {
      // Support both string (user message) and full message object
      const payload = action.payload;
      
      if (typeof payload === 'string') {
        // Legacy: simple string for user message
        state.messages.push({
          id: `temp-${Date.now()}`,
          role: 'user',
          message: payload,
          timestamp: new Date().toISOString(),
          status: 'sending',
          isOptimistic: true
        });
      } else {
        // New: full message object for both user and AI
        state.messages.push({
          id: payload.id || `temp-${Date.now()}`,
          role: payload.role || 'user',
          message: payload.message || payload,
          timestamp: payload.timestamp || new Date().toISOString(),
          status: payload.status || 'sending',
          isOptimistic: true
        });
      }
    },
    // Update message status (sending → success/failed)
    updateMessageStatus: (state, action) => {
      const { id, status, serverId } = action.payload;
      const message = state.messages.find(m => m.id === id);
      if (message) {
        message.status = status;
        if (serverId) {
          message.id = serverId; // Replace temp ID with server ID
        }
      }
    },
    // Retry failed message (reuse same message, no duplicate)
    retryMessage: (state, action) => {
      const { id } = action.payload;
      const message = state.messages.find(m => m.id === id);
      if (message && message.status === 'failed') {
        message.status = 'sending';
        message.timestamp = new Date().toISOString();
      }
    },
    // Remove optimistic message
    removeOptimisticMessage: (state) => {
      state.messages = state.messages.filter(msg => !msg.isOptimistic);
    },
    // Initialize streaming message
    initStreamingMessage: (state, action) => {
      state.streamingMessage = true;
      state.currentChatId = action.payload.chatId;
      
      // Find and store the optimistic message content before removing it
      const optimisticMsg = state.messages.find(m => m.isOptimistic);
      const userMessageContent = optimisticMsg?.message || '';
      
      // Remove optimistic message
      state.messages = state.messages.filter(msg => !msg.isOptimistic);
      
      // Add confirmed user message
      state.messages.push({
        id: action.payload.userMessageId,
        role: 'user',
        message: userMessageContent,
        timestamp: new Date().toISOString()
      });
      
      // Add placeholder AI message for streaming
      state.messages.push({
        role: 'AI',
        message: '',
        timestamp: new Date().toISOString(),
        isStreaming: true
      });
    },
    // Append chunk to streaming message
    appendStreamChunk: (state, action) => {
      const streamingMsg = state.messages.find(msg => msg.isStreaming);
      if (streamingMsg) {
        streamingMsg.message += action.payload;
      }
    },
    // Complete streaming
    completeStreaming: (state) => {
      state.streamingMessage = false;
      const streamingMsg = state.messages.find(msg => msg.isStreaming);
      if (streamingMsg) {
        delete streamingMsg.isStreaming;
      }
    }
  },
  extraReducers: (builder) => {
    builder
      // Send message
      .addCase(sendMessage.pending, (state) => {
        state.sendingMessage = true;
        state.error = null;
      })
      .addCase(sendMessage.fulfilled, (state, action) => {
        state.sendingMessage = false;
        // Streaming already handled the messages, just update the chatId
        state.currentChatId = action.payload.chatId;
      })
      .addCase(sendMessage.rejected, (state, action) => {
        state.sendingMessage = false;
        state.streamingMessage = false;
        state.error = action.payload?.error || 'Failed to send message';
        // Remove optimistic message and streaming message on error
        state.messages = state.messages.filter(msg => !msg.isOptimistic && !msg.isStreaming);
      })

      // Get chat history
      .addCase(getChatHistory.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getChatHistory.fulfilled, (state, action) => {
        state.loading = false;
        state.messages = action.payload.messages;
        state.currentChatId = action.payload.chatId;
        state.chatHistoryLoaded = true;
      })
      .addCase(getChatHistory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.error || 'Failed to fetch chat history';
      })

      // Get all chats
      .addCase(getAllChats.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getAllChats.fulfilled, (state, action) => {
        state.loading = false;
        state.allChats = action.payload.chats;
      })
      .addCase(getAllChats.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.error || 'Failed to fetch chats';
      })

      // Create new chat
      .addCase(createNewChat.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createNewChat.fulfilled, (state, action) => {
        state.loading = false;
        state.currentChatId = action.payload.chatId;
        state.messages = [];
        state.chatHistoryLoaded = false;
      })
      .addCase(createNewChat.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.error || 'Failed to create new chat';
      })

      // Delete chat
      .addCase(deleteChat.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteChat.fulfilled, (state, action) => {
        state.loading = false;
        state.allChats = state.allChats.filter(chat => chat.chatId !== action.payload.chatId);
        
        // If deleted chat was current, clear it
        if (state.currentChatId === action.payload.chatId) {
          state.currentChatId = null;
          state.messages = [];
          state.chatHistoryLoaded = false;
        }
      })
      .addCase(deleteChat.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.error || 'Failed to delete chat';
      })

      // Delete all chats
      .addCase(deleteAllChats.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteAllChats.fulfilled, (state) => {
        state.loading = false;
        state.allChats = [];
        state.currentChatId = null;
        state.messages = [];
        state.chatHistoryLoaded = false;
      })
      .addCase(deleteAllChats.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.error || 'Failed to delete all chats';
      });
  }
});

export const {
  setCurrentChat,
  clearCurrentChat,
  clearError,
  addOptimisticMessage,
  updateMessageStatus,
  retryMessage,
  removeOptimisticMessage,
  initStreamingMessage,
  appendStreamChunk,
  completeStreaming
} = chatSlice.actions;

export default chatSlice.reducer;
