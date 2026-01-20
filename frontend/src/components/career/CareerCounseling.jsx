import { useState, useRef, useEffect } from 'react';
import { Send, User as UserIcon, Sparkles, Plus, Trash2, MessageSquare, Loader2, RefreshCw, AlertCircle } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { useSelector, useDispatch } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { selectUser } from '../../store/slices/userMetadataSlice';
import {
  getAllChats,
  getChatHistory,
  createNewChat,
  deleteChat,
  setCurrentChat,
  clearCurrentChat,
  clearError
} from '../../store/slices/chatSlice';
import useChatStream from '../../hooks/useChatStream';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const CareerCounseling = () => {
  const { user: clerkUser } = useUser();
  const user = useSelector(selectUser);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  
  const { chatId: urlChatId } = useParams();
  
  const {
    currentChatId,
    messages,
    allChats,
    loading,
    error
  } = useSelector((state) => state.chat);

  const { isStreaming, streamingContent, sendMessage: sendStreamingMessage, retryFailedMessage, isWaitingForResponse } = useChatStream({
    onChatCreated: (chatId) => {
      justCreatedChatRef.current = chatId;
    }
  });

  const [inputValue, setInputValue] = useState('');
  const [showHistoryDropdown, setShowHistoryDropdown] = useState(false);
  
  const chatEndRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const isAtBottomRef = useRef(true);
  const textareaRef = useRef(null);
  const historyDropdownRef = useRef(null);
  const justCreatedChatRef = useRef(null);

  useEffect(() => {
    dispatch(getAllChats());
  }, [dispatch]);

  useEffect(() => {
    if (!urlChatId) return;
    if (justCreatedChatRef.current === urlChatId) {
      justCreatedChatRef.current = null;
      return;
    }
    if (currentChatId === urlChatId) return;
    dispatch(setCurrentChat(urlChatId));
    dispatch(getChatHistory(urlChatId));
  }, [urlChatId]);

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    isAtBottomRef.current = scrollHeight - scrollTop - clientHeight < 100;
  };

  useEffect(() => {
    if (scrollContainerRef.current && messages.length > 0) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
      isAtBottomRef.current = true;
    }
  }, [messages.length]);

  useEffect(() => {
    if (isStreaming && scrollContainerRef.current && isAtBottomRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'auto'
      });
    }
  }, [streamingContent, isStreaming]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [inputValue]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        dispatch(clearError());
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error, dispatch]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (historyDropdownRef.current && !historyDropdownRef.current.contains(event.target)) {
        setShowHistoryDropdown(false);
      }
    };

    if (showHistoryDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showHistoryDropdown]);

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isStreaming) return;

    const messageText = inputValue.trim();
    setInputValue('');

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
      isAtBottomRef.current = true;
    }

    try {
      await sendStreamingMessage(messageText);
    } catch (error) {
      console.error('[CareerCounseling] Send message failed:', error);
      alert(error.message || 'Failed to send message');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleNewChat = async () => {
    const result = await dispatch(createNewChat());
    if (result.type === 'chat/createNewChat/fulfilled') {
      setShowHistoryDropdown(false);
      navigate('/career-counseling');
      dispatch(clearCurrentChat());
      justCreatedChatRef.current = null;
      dispatch(getAllChats());
    }
  };

  const handleSelectChat = (chatId) => {
    navigate(`/career-counseling/${chatId}`);
    setShowHistoryDropdown(false);
  };

  const handleDeleteChat = async (chatId, e) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this chat?')) {
      const result = await dispatch(deleteChat(chatId));
      if (result.type === 'chat/deleteChat/fulfilled') {
        if (chatId === urlChatId) {
          navigate('/career-counseling');
          dispatch(clearCurrentChat());
        }
        dispatch(getAllChats());
      }
    }
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInSeconds = Math.floor((now - date) / 1000);
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    
    return date.toLocaleDateString();
  };

  const placeholders = [
    "Tell me about your background...",
    "What career path should I choose?",
    "How can I improve my resume?",
    "What skills should I learn next?",
  ];
  const placeholder = isStreaming
    ? "AI is responding..."
    : placeholders[Math.floor(Date.now() / 5000) % placeholders.length];

  // ONLY NEW CODE: Mobile action buttons to pass to navbar
  const mobileActions = (
    <>
      <button
        onClick={handleNewChat}
        disabled={loading}
        className="p-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:shadow-lg transition-all disabled:opacity-50"
        aria-label="New Chat"
      >
        <Plus className="w-4 h-4" />
      </button>
      <button
        onClick={() => setShowHistoryDropdown(!showHistoryDropdown)}
        className="relative p-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:border-blue-400 transition-all"
        aria-label="Chat History"
      >
        <MessageSquare className="w-4 h-4" />
        {allChats.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
            {allChats.length}
          </span>
        )}
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 flex flex-col lg:flex-row">
      
      {/* MODIFIED: Pass mobileActions prop */}
      <DashboardNavbar mobileTitle="Career Counseling" mobileActions={mobileActions} />

      {/* MODIFIED: Adjusted padding to pt-[60px] */}
      <main className="flex-1 flex flex-col h-[100dvh] overflow-hidden pt-[60px] lg:pt-0 relative">
        
        {/* MODIFIED: Hidden on mobile with lg:flex */}
        <div className="hidden lg:flex flex-shrink-0 sticky top-0 z-30 bg-white/80 backdrop-blur-lg border-b border-slate-200 px-6 py-4">
          <div className="max-w-auto mx-auto flex items-center justify-between w-full">
            
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 flex items-center justify-center shadow-lg">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-gray-900">Career Counseling</h1>
                <p className="text-xs text-gray-600">Powered by Google Gemini AI</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleNewChat}
                disabled={loading}
                className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium hover:shadow-lg hover:scale-105 transition-all flex items-center gap-2 disabled:opacity-50 text-sm"
              >
                <Plus className="w-4 h-4" />
                New Chat
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowHistoryDropdown(!showHistoryDropdown)}
                  className="relative px-4 py-2 bg-white border-2 border-gray-200 text-gray-700 rounded-xl font-medium hover:border-blue-400 hover:shadow-lg transition-all flex items-center gap-2 text-sm"
                >
                  <MessageSquare className="w-4 h-4" />
                  History
                  {allChats.length > 0 && (
                    <span className="absolute -top-2 -right-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center shadow-lg">
                      {allChats.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* MODIFIED: Added ref to history dropdown container */}
        {showHistoryDropdown && (
          <div className="fixed inset-0 z-40" ref={historyDropdownRef}>
            <div 
              className="absolute inset-0 bg-black/20 backdrop-blur-sm"
              onClick={() => setShowHistoryDropdown(false)}
            />
            <div className="absolute right-4 top-16 lg:right-6 lg:top-20 w-80 lg:w-96 max-h-[600px] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50">
              <div className="p-4 border-b border-slate-200 bg-gradient-to-r from-blue-50 to-purple-50 rounded-t-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-gray-900">Chat History</h3>
                    {allChats.length > 0 && (
                      <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-1 rounded-full">
                        {allChats.length}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setShowHistoryDropdown(false)}
                    className="p-1.5 rounded-lg hover:bg-white/50 transition-colors"
                  >
                    <XIcon />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto max-h-[500px] p-3">
                {loading && allChats.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
                    <p className="text-sm text-gray-500">Loading conversations...</p>
                  </div>
                ) : allChats.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                      <MessageSquare className="w-8 h-8 text-gray-400" />
                    </div>
                    <p className="text-sm text-gray-600 font-medium mb-1">No conversations yet</p>
                    <p className="text-xs text-gray-500">Start chatting to get career guidance!</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {allChats.map((chat) => (
                      <div
                        key={chat.chatId}
                        onClick={() => handleSelectChat(chat.chatId)}
                        className={`relative group p-3 rounded-xl cursor-pointer transition-all hover:translate-x-0.5 ${
                          urlChatId === chat.chatId
                            ? 'bg-gradient-to-r from-blue-50 to-purple-50 border-2 border-blue-300 shadow-md'
                            : 'bg-gray-50 hover:bg-gray-100 border-2 border-transparent hover:border-blue-200'
                        }`}
                      >
                        {urlChatId === chat.chatId && (
                          <div className="absolute left-0 top-3 h-8 w-1 rounded-full bg-gradient-to-b from-blue-500 to-purple-500" />
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 line-clamp-2 mb-1">
                              {chat.lastMessage}
                            </p>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-500">
                                {formatTimestamp(chat.lastMessageTime)}
                              </span>
                              <span className="text-xs text-gray-400">•</span>
                              <span className="text-xs text-gray-500 flex items-center gap-1">
                                <MessageSquare className="w-3 h-3" />
                                {chat.messageCount}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={(e) => handleDeleteChat(chat.chatId, e)}
                            className="flex-shrink-0 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-100 transition-all"
                            title="Delete conversation"
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm max-w-4xl mx-auto">
            {error}
          </div>
        )}

        {/* Chat Container - ALL UNCHANGED BELOW THIS POINT */}
        <div className="flex-1 flex flex-col max-w-auto mx-auto w-full overflow-hidden">
          <div 
            ref={scrollContainerRef} 
            onScroll={handleScroll}  
            className="flex-1 overflow-y-auto"
          >
            {messages.length === 0 && !isStreaming && (
              <div className="flex flex-col items-center justify-center h-full px-4 py-20">
                <div className="relative mb-8">
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-400 to-purple-600 rounded-3xl blur-xl opacity-30 animate-pulse"></div>
                  <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 flex items-center justify-center shadow-2xl">
                    <Sparkles className="w-10 h-10 text-white" />
                  </div>
                </div>
                <p className="text-xs uppercase tracking-[0.4em] text-gray-500 mb-3">AI Assistant</p>
                <h2 className="text-3xl font-bold text-gray-900 mb-3">Career Counseling</h2>
                <p className="text-gray-600 text-center max-w-md mb-10 leading-relaxed">
                  Get personalized career guidance powered by Google Gemini AI.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl">
                  <button
                    onClick={() => setInputValue("What career paths are best for someone with tech skills?")}
                    className="p-5 text-left bg-white/80 backdrop-blur-sm border border-slate-200 rounded-2xl hover:bg-white hover:shadow-lg hover:scale-105 transition-all group"
                  >
                    <div className="text-sm font-semibold text-gray-900 mb-1.5 flex items-center gap-2">
                      <span className="text-blue-600">🚀</span> Explore Career Paths
                    </div>
                    <div className="text-xs text-gray-600">Find the right career direction</div>
                  </button>
                  <button
                    onClick={() => setInputValue("How can I improve my resume?")}
                    className="p-5 text-left bg-white/80 backdrop-blur-sm border border-slate-200 rounded-2xl hover:bg-white hover:shadow-lg hover:scale-105 transition-all group"
                  >
                    <div className="text-sm font-semibold text-gray-900 mb-1.5 flex items-center gap-2">
                      <span className="text-purple-600">📄</span> Resume Tips
                    </div>
                    <div className="text-xs text-gray-600">Stand out to employers</div>
                  </button>
                  <button
                    onClick={() => setInputValue("What skills should I learn to advance in my career?")}
                    className="p-5 text-left bg-white/80 backdrop-blur-sm border border-slate-200 rounded-2xl hover:bg-white hover:shadow-lg hover:scale-105 transition-all group"
                  >
                    <div className="text-sm font-semibold text-gray-900 mb-1.5 flex items-center gap-2">
                      <span className="text-green-600">💡</span> Skill Development
                    </div>
                    <div className="text-xs text-gray-600">Build your expertise</div>
                  </button>
                  <button
                    onClick={() => setInputValue("How do I prepare for a job interview?")}
                    className="p-5 text-left bg-white/80 backdrop-blur-sm border border-slate-200 rounded-2xl hover:bg-white hover:shadow-lg hover:scale-105 transition-all group"
                  >
                    <div className="text-sm font-semibold text-gray-900 mb-1.5 flex items-center gap-2">
                      <span className="text-orange-600">🎯</span> Interview Prep
                    </div>
                    <div className="text-xs text-gray-600">Ace your next interview</div>
                  </button>
                </div>
              </div>
            )}

            {messages.length > 0 && (
              <div className="px-4 py-6 space-y-4 max-w-4xl mx-auto" aria-live="polite">
                {messages.map((message, index) => (
                  <div key={message.id || `msg-${index}`}>
                    <div
                      className={`flex items-start gap-3 ${
                        message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <div
                        className={`flex-shrink-0 w-9 h-9 rounded-2xl flex items-center justify-center shadow-sm ${
                          message.role === 'user'
                            ? 'bg-gradient-to-br from-gray-800 to-gray-900 text-white'
                            : 'bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 text-white'
                        }`}
                      >
                        {message.role === 'user' ? (
                          <UserIcon className="w-4 h-4" />
                        ) : (
                          <Sparkles className="w-5 h-5" />
                        )}
                      </div>

                      <div className={`flex-1 max-w-[85%] md:max-w-[75%] ${message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}`}>
                        <div className="flex flex-col gap-2">
                          <div className={`relative rounded-2xl px-4 py-3 ${
                            message.role === 'user'
                              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                              : 'bg-white border border-slate-200 shadow-sm text-gray-800'
                          } ${message.status === 'failed' ? 'opacity-70' : ''}`}>
                            {message.role === 'AI' && (
                              <span className="absolute left-0 top-3 h-6 w-1 rounded-full bg-gradient-to-b from-blue-500 to-purple-500" />
                            )}
                            <div className="text-[15px] leading-7 whitespace-pre-wrap break-words">
                              {message.message}
                            </div>
                            {message.timestamp && (
                              <div className={`text-xs mt-1 ${
                                message.role === 'user' ? 'text-blue-100' : 'text-gray-400'
                              }`}>
                                {new Date(message.timestamp).toLocaleTimeString()}
                              </div>
                            )}
                          </div>

                          {/* Retry UI - Only for failed user messages */}
                          {message.status === 'failed' && message.role === 'user' && (
                            <div className={`flex items-center gap-2 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                              <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-xl text-sm">
                                <AlertCircle className="w-4 h-4 text-red-600" />
                                <span className="text-red-700 font-medium">Failed to get response</span>
                                <button
                                  onClick={() => retryFailedMessage(message.id, message.message)}
                                  className="ml-2 px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors flex items-center gap-1.5"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Retry
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {/* AI Typing Indicator - Shows while waiting for response */}
                {isWaitingForResponse && (
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-9 h-9 rounded-2xl flex items-center justify-center bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 text-white shadow-sm">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="flex-1 max-w-[85%] md:max-w-[75%] flex justify-start">
                      <div className="relative rounded-2xl px-4 py-3 bg-white border border-slate-200 shadow-sm text-gray-800">
                        <span className="absolute left-0 top-3 h-6 w-1 rounded-full bg-gradient-to-b from-blue-500 to-purple-500" />
                        <div className="flex items-center gap-1.5 py-1">
                          <span className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                          <span className="w-2.5 h-2.5 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                          <span className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* AI Streaming Response - Shows when content is being streamed */}
                {isStreaming && streamingContent && (
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-9 h-9 rounded-2xl flex items-center justify-center bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 text-white shadow-sm">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="flex-1 max-w-[85%] md:max-w-[75%] flex justify-start">
                      <div className="relative rounded-2xl px-4 py-3 bg-white border border-slate-200 shadow-sm text-gray-800">
                        <span className="absolute left-0 top-3 h-6 w-1 rounded-full bg-gradient-to-b from-blue-500 to-purple-500" />
                        <div className="text-[15px] leading-7 whitespace-pre-wrap break-words">
                          {streamingContent}
                          <span className="inline-flex gap-1 ml-2">
                            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" />
                            <span className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          <div className="sticky bottom-0 z-20">
            <div className="pointer-events-none absolute inset-x-0 -top-16 h-16 bg-gradient-to-t from-slate-50 via-slate-50/50 to-transparent" />
            <div className="px-4 pb-4">
              <div className="max-w-4xl mx-auto">
                <div className="relative flex items-end gap-3 bg-white rounded-3xl shadow-[0_6px_20px_rgba(0,0,0,0.05)] ring-1 ring-slate-200 focus-within:ring-blue-400 transition-all px-5 py-3">
                  <textarea
                    ref={textareaRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={isStreaming}
                    rows={1}
                    className="flex-1 resize-none bg-transparent border-none outline-none text-gray-900 placeholder-gray-400 text-[15px] leading-6 py-2 max-h-[200px] disabled:opacity-50"
                    style={{ minHeight: "24px" }}
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={!inputValue.trim() || isStreaming}
                    className={`flex-shrink-0 p-2.5 rounded-full transition-all ${
                      inputValue.trim() && !isStreaming
                        ? "bg-gray-900 text-white hover:bg-black"
                        : "bg-transparent text-gray-400"
                    } disabled:opacity-30 disabled:cursor-not-allowed`}
                  >
                    {isStreaming ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-xs text-gray-500 text-center">
                  Powered by Google Gemini AI
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

const XIcon = () => (
  <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

export default CareerCounseling;