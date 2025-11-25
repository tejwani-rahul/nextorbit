import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User as UserIcon, Sparkles } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { useSelector } from 'react-redux';
import { selectUser } from '../../store/slices/userMetadataSlice';
import DashboardNavbar from '../dashboard/DashboardNavbar';

const CareerCounseling = () => {
  const { user: clerkUser } = useUser();
  const user = useSelector(selectUser);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef(null);
  const inputRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [inputValue]);

  // Placeholder async function to simulate AI response
  const getAIResponse = async (userMessage) => {
    // Simulate API call delay
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Placeholder responses based on keywords
    const lowerMessage = userMessage.toLowerCase();
    
    if (lowerMessage.includes('career') || lowerMessage.includes('job')) {
      return 'Great question about careers! To provide you with the best guidance, could you tell me more about your interests, skills, or the field you\'re considering? This will help me give you personalized advice.';
    } else if (lowerMessage.includes('skill') || lowerMessage.includes('learn')) {
      return 'Learning new skills is an excellent way to advance your career! Based on current market trends, skills in technology, data analysis, communication, and problem-solving are highly valued. What area interests you most?';
    } else if (lowerMessage.includes('resume') || lowerMessage.includes('cv')) {
      return 'I can help you with resume tips! A strong resume should highlight your achievements, use action verbs, and be tailored to each position. Would you like specific advice on any section?';
    } else if (lowerMessage.includes('interview')) {
      return 'Interview preparation is key to success! I recommend researching the company, practicing common questions, and preparing examples of your accomplishments. Would you like to practice some interview questions?';
    } else {
      return 'That\'s interesting! I\'m here to help with career guidance, skill development, resume tips, interview preparation, and career path exploration. What would you like to focus on?';
    }
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isTyping) return;

    const userMessage = {
      id: Date.now(),
      type: 'user',
      text: inputValue,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsTyping(true);

    try {
      // Get AI response (placeholder function)
      const aiResponse = await getAIResponse(inputValue);

      const aiMessage = {
        id: Date.now() + 1,
        type: 'ai',
        text: aiResponse,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (error) {
      console.error('Error getting AI response:', error);
      const errorMessage = {
        id: Date.now() + 1,
        type: 'ai',
        text: 'I apologize, but I encountered an error. Please try again.',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200 px-4 py-3">
        <div className="flex items-center justify-center">
          <h1 className="text-lg font-semibold text-gray-900">Career Counseling</h1>
        </div>
      </div>

      <DashboardNavbar />

      <main className="flex-1 flex flex-col pt-14 lg:pt-0">
        {/* Chat Container */}
        <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full">
          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto">
            {/* Empty State */}
            {messages.length === 0 && (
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
                  Get personalized career guidance, explore opportunities, and plan your professional journey with our AI-powered counselor.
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
                    onClick={() => setInputValue("What skills should I learn in 2025?")}
                    className="p-5 text-left bg-white/80 backdrop-blur-sm border border-slate-200 rounded-2xl hover:bg-white hover:shadow-lg hover:scale-105 transition-all group"
                  >
                    <div className="text-sm font-semibold text-gray-900 mb-1.5 flex items-center gap-2">
                      <span className="text-green-600">💡</span> Skill Development
                    </div>
                    <div className="text-xs text-gray-600">Stay ahead in your field</div>
                  </button>
                  <button
                    onClick={() => setInputValue("How do I prepare for technical interviews?")}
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

            {/* Messages */}
            {messages.length > 0 && (
              <div className="px-4 py-6 space-y-6">
                {messages.map((message) => (
                  <div key={message.id} className={`flex items-start gap-4 group ${message.type === 'ai' ? 'bg-white/60 backdrop-blur-sm -mx-4 px-4 py-4 border-y border-slate-100' : ''}`}>
                    {/* Avatar */}
                    <div className={`flex-shrink-0 w-9 h-9 rounded-2xl flex items-center justify-center shadow-sm ${
                      message.type === 'user'
                        ? 'bg-gradient-to-br from-gray-800 to-gray-900 text-white'
                        : 'bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 text-white'
                    }`}>
                      {message.type === 'user' ? (
                        <UserIcon className="w-4 h-4" />
                      ) : (
                        <Sparkles className="w-5 h-5" />
                      )}
                    </div>

                    {/* Message Content */}
                    <div className="flex-1 space-y-1 overflow-hidden">
                      <div className="font-semibold text-sm text-gray-900">
                        {message.type === 'user' ? user?.name || 'You' : 'Career Assistant'}
                      </div>
                      <div className="text-[15px] leading-7 text-gray-800 whitespace-pre-wrap break-words">
                        {message.text}
                      </div>
                    </div>
                  </div>
                ))}

                {/* Typing Indicator */}
                {isTyping && (
                  <div className="flex items-start gap-4 bg-white/60 backdrop-blur-sm -mx-4 px-4 py-4 border-y border-slate-100">
                    <div className="flex-shrink-0 w-9 h-9 rounded-2xl flex items-center justify-center bg-gradient-to-br from-blue-500 via-purple-500 to-blue-600 text-white shadow-sm">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="flex-1 space-y-1">
                      <div className="font-semibold text-sm text-gray-900">Career Assistant</div>
                      <div className="flex items-center gap-1 py-3">
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                        <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                        <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="border-t border-slate-200 p-4 bg-white/80 backdrop-blur-lg">
            <div className="max-w-4xl mx-auto">
              <div className="relative flex items-end gap-3 bg-white border-2 border-slate-200 rounded-3xl shadow-lg focus-within:border-blue-400 focus-within:shadow-xl transition-all px-5 py-3">
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Message Career Assistant..."
                  disabled={isTyping}
                  rows={1}
                  className="flex-1 resize-none bg-transparent border-none outline-none text-gray-900 placeholder-gray-400 text-[15px] leading-6 py-2 max-h-[200px] disabled:opacity-50"
                  style={{ minHeight: '24px' }}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!inputValue.trim() || isTyping}
                  className={`flex-shrink-0 p-2.5 rounded-full transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                    inputValue.trim() && !isTyping
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:shadow-lg hover:scale-105'
                      : 'bg-transparent text-gray-400'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-gray-500 text-center mt-2">
                Career Assistant can make mistakes. Verify important information.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CareerCounseling;
