import { useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useAuth } from '@clerk/clerk-react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../api/axios';
import {
  addOptimisticMessage,
  updateMessageStatus,
  retryMessage,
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
   * 1. Add user message optimistically to Redux with status: 'sending'
   * 2. Initialize streaming state
   * 3. Fetch with streaming response
   * 4. Capture X-Chat-Id and X-User-Message-Id from headers
   * 5. Stream chunks to local state (prevents Redux re-render storm)
   * 6. When complete, add AI message optimistically to Redux
   * 7. Update chat context if new chat
   * 8. Refresh chat list (no getChatHistory - trust optimistic update)
   * 9. Mark user message as 'success' or 'failed'
   * 
   * @param {string} messageText - The user's message
   * @param {Object} options - Send options
   * @param {string} options.retryMessageId - If retrying, the existing message ID
   * @returns {Promise<string>} - Returns the message ID
   */
  const sendMessage = useCallback(async (messageText, options = {}) => {
    if (!messageText?.trim() || isStreaming) return null;

    const trimmedMessage = messageText.trim();
    const { retryMessageId } = options;

    // 1. Optimistic Update: Add/update user message in Redux
    let messageId = retryMessageId;
    
    if (retryMessageId) {
      // Retry: Update existing message status
      dispatch(retryMessage({ id: retryMessageId }));
    } else {
      // New message: Add optimistically with temp ID
      messageId = `temp-${Date.now()}`;
      dispatch(addOptimisticMessage({
        id: messageId,
        message: trimmedMessage,
        role: 'user',
        status: 'sending'
      }));
    }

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
      const url = `${axiosInstance.defaults.baseURL}/career-counseling/message`;
      
      // 5. Use fetch for streaming (axios doesn't support streaming in browser)
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          message: trimmedMessage, 
          chatId: currentChatId,
          messageId: retryMessageId, // Pass messageId for retry (backend will UPDATE instead of INSERT)
          isRetry: !!retryMessageId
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
        // Update message with server ID
        dispatch(updateMessageStatus({ 
          id: messageId, 
          serverId: userMessageId 
        }));
        messageId = userMessageId; // Use server ID from now on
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

      // 8. Stream finished - Mark user message as success
      dispatch(updateMessageStatus({ 
        id: messageId, 
        status: 'success' 
      }));

      // 9. Add AI message to Redux BEFORE clearing stream (prevents flash)
      dispatch(addOptimisticMessage({
        role: 'AI',
        message: fullResponse,
        status: 'success',
        timestamp: new Date().toISOString()
      }));

      // 10. Clear streaming state
      setIsStreaming(false);
      setStreamingContent('');

      // 11. Refresh chat list in background (no getChatHistory - trust optimistic update)
      console.log('[useChatStream] Refreshing chat list');
      await dispatch(getAllChats());

      return messageId; // Return message ID for reference

    } catch (error) {
      console.error('[useChatStream] Error:', error);
      
      // Mark message as failed
      dispatch(updateMessageStatus({ 
        id: messageId, 
        status: 'failed' 
      }));
      
      // Cleanup on error
      setIsStreaming(false);
      setStreamingContent('');
      dispatch(clearError());
      
      // User-friendly error
      throw new Error(`Failed to send message: ${error.message}`);
    }
  }, [currentChatId, dispatch, getToken, isStreaming, navigate, onChatCreated]);

  /**
   * Retry a failed message
   * @param {string} failedMessageId - The ID of the failed message
   * @param {string} messageText - The original message text
   */
  const retryFailedMessage = useCallback(async (failedMessageId, messageText) => {
    return await sendMessage(messageText, { retryMessageId: failedMessageId });
  }, [sendMessage]);

  return {
    isStreaming,
    streamingContent,
    sendMessage,
    retryFailedMessage,
    // Helper flag: true when waiting for AI response to start (shows loading dots)
    isWaitingForResponse: isStreaming && !streamingContent
  };
};

export default useChatStream;
