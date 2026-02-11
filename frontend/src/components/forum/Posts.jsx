import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { Heart, MessageCircle, Clock, Send, MoreVertical, ThumbsUp, Share2, Bookmark } from 'lucide-react';

const CommunityForum = ({ token: propToken }) => {
  // Get auth from Clerk
  const { getToken } = useAuth();
  const [clerkToken, setClerkToken] = useState(null);
  
  // Use either prop token or fetch from Clerk
  const token = propToken || clerkToken;
  
  const [posts, setPosts] = useState([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedPosts, setExpandedPosts] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [replyInputs, setReplyInputs] = useState({});
  const textareaRef = useRef(null);

  // Backend forum URL
  const API_URL = 'http://localhost:5000/forum';

  // Fetch token from Clerk if not provided as prop
  useEffect(() => {
    const fetchToken = async () => {
      try {
        const token = await getToken();
        setClerkToken(token);
      } catch (error) {
        console.error('[FORUM] Error fetching token:', error);
      }
    };
    
    if (!propToken) {
      fetchToken();
    }
  }, [getToken, propToken]);

  // Fetch all posts
  const fetchPosts = async () => {
    if (!token) {
      console.error('[FORUM] Cannot fetch posts: No token available');
      return;
    }
    
    try {
      const res = await fetch(`${API_URL}/posts`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });

      if (!res.ok) {
        console.error('Failed to fetch posts', res.status);
        return;
      }

      const data = await res.json();
      console.log('[FORUM] Fetched posts:', data.length);
      setPosts(data);
    } catch (err) {
      console.error('Error fetching posts:', err);
    }
  };

  // Initial fetch + polling
  useEffect(() => {
    if (token) {
      fetchPosts();
      const interval = setInterval(fetchPosts, 5000);
      return () => clearInterval(interval);
    }
  }, [token]);

  // Create new post - FIXED
  const handleCreatePost = async () => {
    if (!token) {
      alert('Please sign in to create a post');
      return;
    }
    
    if (!newPostContent.trim() || isSubmitting) return;
    
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          title: 'New Post',
          content: newPostContent 
        }),
      });

      if (res.ok) {
        const newPost = await res.json();
        console.log('[FORUM] Created post:', newPost);
        
        // Add to beginning of posts array
        setPosts(prevPosts => [newPost, ...prevPosts]);
        setNewPostContent('');
        
        // Clear and focus textarea
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
      } else {
        const errorText = await res.text();
        console.error('Failed to create post', res.status, errorText);
        alert(`Failed to create post: ${res.status}`);
      }
    } catch (err) {
      console.error('Error creating post:', err);
      alert('Error creating post: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Like/unlike post
  const handleLikePost = async (postId) => {
    if (!token) {
      alert('Please sign in to like posts');
      return;
    }
    
    try {
      const res = await fetch(`${API_URL}/posts/${postId}/like`, {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      if (res.ok) {
        const updatedPost = await res.json();
        // Update the specific post in the posts array
        setPosts(prevPosts => 
          prevPosts.map(p => 
            p._id === postId ? updatedPost : p
          )
        );
      }
    } catch (err) {
      console.error('Error liking post:', err);
    }
  };

  // Add reply to a post
  const handleAddReply = async (postId) => {
    if (!token) {
      alert('Please sign in to reply');
      return;
    }
    
    const content = replyInputs[postId];
    if (!content?.trim()) return;

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/replies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      });

      if (res.ok) {
        const newReply = await res.json();
        setReplyInputs(prev => ({ ...prev, [postId]: '' }));
        
        // Update posts to include the new reply
        setPosts(prevPosts => 
          prevPosts.map(post => {
            if (post._id === postId) {
              return {
                ...post,
                replies: [newReply, ...(post.replies || [])]
              };
            }
            return post;
          })
        );
      }
    } catch (err) {
      console.error('Error adding reply:', err);
    }
  };

  // Add comment to a reply
  const handleAddComment = async (replyId, postId) => {
    if (!token) {
      alert('Please sign in to comment');
      return;
    }
    
    const content = commentInputs[replyId];
    if (!content?.trim()) return;

    try {
      const res = await fetch(`${API_URL}/replies/${replyId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      });

      if (res.ok) {
        const newComment = await res.json();
        setCommentInputs(prev => ({ ...prev, [replyId]: '' }));
        
        // Update posts to include the new comment
        setPosts(prevPosts => 
          prevPosts.map(post => {
            if (post._id === postId) {
              return {
                ...post,
                replies: post.replies?.map(reply => {
                  if (reply._id === replyId) {
                    return {
                      ...reply,
                      comments: [newComment, ...(reply.comments || [])]
                    };
                  }
                  return reply;
                }) || []
              };
            }
            return post;
          })
        );
      }
    } catch (err) {
      console.error('Error adding comment:', err);
    }
  };

  const togglePost = (postId) => {
    setExpandedPosts(prev => ({ ...prev, [postId]: !prev[postId] }));
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return 'Just now';
    const date = new Date(timestamp);
    const diff = new Date() - date;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(diff / 3600000);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(diff / 86400000);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  };

  // Handle Enter key for posting
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleCreatePost();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      {/* Create Post Card - Fixed */}
      <div className="mb-8 bg-white rounded-2xl shadow-md p-6 border border-gray-100">
        <div className="flex items-start gap-4">
          {/* User Avatar */}
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-lg">
            {token ? (posts[0]?.authorId?.fullName?.charAt(0) || 'U') : '?'}
          </div>
          
          <div className="flex-1">
            <textarea
              ref={textareaRef}
              value={newPostContent}
              onChange={e => setNewPostContent(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder={token ? "What's on your mind?" : "Sign in to create a post"}
              className="w-full border-0 focus:ring-0 resize-none text-gray-800 placeholder-gray-500 text-lg"
              rows="3"
              disabled={!token}
            />
            
            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <div className="text-sm text-gray-500">
                {newPostContent.length}/500
              </div>
              
              <button
                onClick={handleCreatePost}
                disabled={!newPostContent.trim() || isSubmitting || !token}
                className={`px-6 py-2 rounded-full font-medium transition-all ${
                  !newPostContent.trim() || isSubmitting || !token
                    ? 'bg-gray-300 cursor-not-allowed text-gray-500'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                }`}
              >
                {isSubmitting ? (
                  <span className="flex items-center">
                    <svg className="animate-spin h-4 w-4 mr-2" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Posting...
                  </span>
                ) : !token ? 'Sign In Required' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Posts List - FIXED RENDERING */}
      <div className="space-y-6">
        {posts.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-gray-400 mb-4">
              <MessageCircle size={48} className="mx-auto opacity-50" />
            </div>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">No posts yet</h3>
            <p className="text-gray-500">Be the first to share something!</p>
          </div>
        ) : (
          posts.map(post => {
            const isExpanded = expandedPosts[post._id];
            const postLikes = post.likes?.length || 0;
            const postReplies = post.replies?.length || 0;
            
            return (
              <div 
                key={post._id} 
                className="bg-white rounded-2xl shadow-md overflow-hidden border border-gray-100 hover:shadow-lg transition-shadow duration-300"
              >
                {/* Post Header */}
                <div className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                        {post.authorId?.fullName?.charAt(0) || 'U'}
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900">
                          {post.authorId?.fullName || 'Anonymous User'}
                        </h3>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <Clock size={14} />
                          <span>{formatTime(post.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                    
                    <button className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100">
                      <MoreVertical size={20} />
                    </button>
                  </div>

                  {/* Post Content */}
                  <div className="mb-4">
                    <p className="text-gray-800 text-lg whitespace-pre-wrap break-words">
                      {post.content}
                    </p>
                  </div>

                  {/* Post Stats */}
                  <div className="flex items-center gap-6 text-sm text-gray-500 mb-4">
                    <div className="flex items-center gap-1">
                      <Heart size={16} className="text-red-500" />
                      <span>{postLikes} like{postLikes !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MessageCircle size={16} className="text-blue-500" />
                      <span>{postReplies} repl{postReplies !== 1 ? 'ies' : 'y'}</span>
                    </div>
                  </div>

                  {/* Post Actions */}
                  <div className="flex border-t border-b border-gray-100">
                    <button
                      onClick={() => handleLikePost(post._id)}
                      className={`flex-1 flex items-center justify-center gap-2 py-3 hover:bg-gray-50 transition-colors ${
                        post.likes?.some(like => like === (post.authorId?._id || post.authorId?.id)) 
                          ? 'text-red-500' 
                          : 'text-gray-600 hover:text-red-500'
                      }`}
                    >
                      <ThumbsUp size={20} />
                      <span>Like</span>
                    </button>
                    
                    <button
                      onClick={() => togglePost(post._id)}
                      className="flex-1 flex items-center justify-center gap-2 py-3 text-gray-600 hover:text-blue-600 hover:bg-gray-50 transition-colors"
                    >
                      <MessageCircle size={20} />
                      <span>Comment</span>
                    </button>
                    
                    <button className="flex-1 flex items-center justify-center gap-2 py-3 text-gray-600 hover:text-green-600 hover:bg-gray-50 transition-colors">
                      <Share2 size={20} />
                      <span>Share</span>
                    </button>
                  </div>
                </div>

                {/* Replies Section - Only show when expanded */}
                {isExpanded && (
                  <div className="bg-gray-50 border-t border-gray-100 p-6">
                    {/* Reply Input */}
                    <div className="mb-6">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 bg-gray-300 rounded-full"></div>
                        <div className="flex-1">
                          <input
                            type="text"
                            placeholder="Write a reply..."
                            value={replyInputs[post._id] || ''}
                            onChange={e => setReplyInputs({ ...replyInputs, [post._id]: e.target.value })}
                            onKeyDown={e => e.key === 'Enter' && handleAddReply(post._id)}
                            className="w-full border border-gray-300 rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Replies List */}
                    {post.replies?.length > 0 ? (
                      <div className="space-y-4">
                        {post.replies.map(reply => (
                          <div key={reply._id} className="bg-white rounded-xl p-4 border border-gray-200">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 bg-gradient-to-br from-green-400 to-green-600 rounded-full flex items-center justify-center text-white text-sm font-semibold">
                                  {reply.authorId?.fullName?.charAt(0) || 'U'}
                                </div>
                                <div>
                                  <h4 className="font-medium text-gray-900">
                                    {reply.authorId?.fullName || 'Anonymous'}
                                  </h4>
                                  <div className="flex items-center gap-1 text-xs text-gray-500">
                                    <Clock size={12} />
                                    <span>{formatTime(reply.createdAt)}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            <p className="text-gray-700 mb-3">{reply.content}</p>
                            
                            {/* Comment Input for this reply */}
                            <div className="ml-10 mb-3">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="Add a comment..."
                                  value={commentInputs[reply._id] || ''}
                                  onChange={e => setCommentInputs({ ...commentInputs, [reply._id]: e.target.value })}
                                  onKeyDown={e => e.key === 'Enter' && handleAddComment(reply._id, post._id)}
                                  className="flex-1 border border-gray-300 rounded-full px-3 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                            </div>

                            {/* Comments List */}
                            {reply.comments?.length > 0 && (
                              <div className="ml-10 space-y-2">
                                {reply.comments.map(comment => (
                                  <div key={comment._id} className="bg-gray-50 rounded-lg p-3">
                                    <div className="flex items-center gap-2 mb-1">
                                      <div className="w-6 h-6 bg-gradient-to-br from-purple-400 to-purple-600 rounded-full flex items-center justify-center text-white text-xs font-semibold">
                                        {comment.authorId?.fullName?.charAt(0) || 'U'}
                                      </div>
                                      <span className="font-medium text-sm text-gray-900">
                                        {comment.authorId?.fullName || 'Anonymous'}
                                      </span>
                                      <span className="text-xs text-gray-500">
                                        {formatTime(comment.createdAt)}
                                      </span>


                                      
                                    </div>
                                    <p className="text-sm text-gray-700">{comment.content}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-gray-500">
                        <MessageCircle size={24} className="mx-auto mb-2 opacity-50" />
                        <p>No replies yet. Be the first to respond!</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CommunityForum;