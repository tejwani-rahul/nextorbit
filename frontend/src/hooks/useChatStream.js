import { useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useAuth } from '@clerk/clerk-react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../api/axios';
import {
  addOptimisticMessage,
  setCurrentChat,
  getAllChats,
  clearError
} from '../store/slices/chatSlice';

/**
 * Production-grade streaming hook for chat messages
 * 
 * Architecture:
 * - Manages streaming lifecycle (fetch, reader, decoder)
 * - Dispatches to Redux for state updates (single source of truth)
 * - URL-driven: Updates browser URL when new chat is created
 * - Hydration guard: Signals when chat is created to prevent refetch flicker
 * - Returns streaming state and send function to component
 * - Handles optimistic updates without refetching
 * 
 * @param {Object} options - Hook configuration
 * @param {Function} options.onChatCreated - Callback when new chat is created
 * @returns {Object} { isStreaming, streamingContent, sendMessage }
 */
const useChatStream = (options = {}) => {
  const { onChatCreated } = options;
  const dispatch = useDispatch();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const { currentChatId } = useSelector((state) => state.chat);

  // Local streaming state (not persisted to Redux during active stream)
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');

  /**
   * Send a message with industrial-grade streaming
   * 
   * Flow:
   * 1. Add user message optimistically to Redux
   * 2. Initialize streaming state
   * 3. Fetch with streaming response
   * 4. Capture X-Chat-Id and X-User-Message-Id from headers
   * 5. Stream chunks to local state (prevents Redux re-render storm)
   * 6. When complete, add AI message optimistically to Redux
   * 7. Update chat context if new chat
   * 8. Refresh chat list (no getChatHistory - trust optimistic update)
   * 
   * @param {string} messageText - The user's message
   * @returns {Promise<void>}
   */
  const sendMessage = useCallback(async (messageText) => {
    if (!messageText?.trim() || isStreaming) return;

    const trimmedMessage = messageText.trim();

    // 1. Optimistic Update: Add user message to Redux immediately
    dispatch(addOptimisticMessage(trimmedMessage));

    // 2. Initialize streaming state
    setIsStreaming(true);
    setStreamingContent('');

    // Track chat ID locally (don't dispatch to Redux yet to avoid triggering effects)
    let activeChatId = currentChatId;
    let userMessageId = null;

    try {
      // 3. Get auth token
      const token = await getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      // 4. Use axios to construct the URL and get base config
      const url = `${axiosInstance.defaults.baseURL}/chat/simulate`;
      
      // 5. Use fetch for streaming (axios doesn't support streaming in browser)
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          message: trimmedMessage, 
          chatId: currentChatId 
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // 6. Extract metadata from headers (production-grade sync)
      console.log('[useChatStream] Response headers:', {
        'X-Chat-Id': response.headers.get('X-Chat-Id'),
        'X-User-Message-Id': response.headers.get('X-User-Message-Id'),
        'Content-Type': response.headers.get('Content-Type')
      });
      
      const newChatId = response.headers.get('X-Chat-Id');
      userMessageId = response.headers.get('X-User-Message-Id');
      
      console.log('[useChatStream] Before assignment - activeChatId:', activeChatId);
      console.log('[useChatStream] Before assignment - currentChatId:', currentChatId);
      
      if (newChatId) {
        activeChatId = newChatId;
        console.log('[useChatStream] ✅ Captured X-Chat-Id:', activeChatId);
        
        // CRITICAL: Update URL immediately (before stream) for refresh-safety
        if (activeChatId !== currentChatId) {
          console.log('[useChatStream] 🔄 Updating URL immediately:', activeChatId);
          
          // Signal that this chat was just created (prevents refetch flicker)
          if (onChatCreated) {
            onChatCreated(activeChatId);
          }
          
          navigate(`/career-counseling/${activeChatId}`, { replace: true });
          dispatch(setCurrentChat(activeChatId));
        }
      } else {
        console.error('[useChatStream] ❌ No X-Chat-Id header in response!');
      }
      
      if (userMessageId) {
        console.log('[useChatStream] Captured X-User-Message-Id:', userMessageId);
      }
      
      // 7. Stream response chunks
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        fullResponse += chunk;
        
        // Update local state only (no Redux during hot path)
        setStreamingContent(fullResponse);
      }

      // 7. Stream finished - Optimistic Bridge
      // Add AI message to Redux BEFORE clearing stream (prevents flash)
      dispatch(addOptimisticMessage({
        role: 'AI',
        message: fullResponse,
        timestamp: new Date().toISOString()
      }));

      // 8. Clear streaming state
      setIsStreaming(false);
      setStreamingContent('');

      // 9. Refresh chat list in background (no getChatHistory - trust optimistic update)
      console.log('[useChatStream] Refreshing chat list');
      await dispatch(getAllChats());

    } catch (error) {
      console.error('[useChatStream] Error:', error);
      
      // Cleanup on error
      setIsStreaming(false);
      setStreamingContent('');
      dispatch(clearError());
      
      // User-friendly error
      throw new Error(`Failed to send message: ${error.message}`);
    }
  }, [currentChatId, dispatch, getToken, isStreaming, navigate, onChatCreated]);

  return {
    isStreaming,
    streamingContent,
    sendMessage,
    // Helper flag: true when waiting for AI response to start (shows loading dots)
    isWaitingForResponse: isStreaming && !streamingContent
  };
};

export default useChatStream;
