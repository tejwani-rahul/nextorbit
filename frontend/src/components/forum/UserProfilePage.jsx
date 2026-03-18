import { useState, useEffect } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { Heart, MessageCircle, Clock, Trash2, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const UserProfilePage = ({ token: propToken }) => {
  const { getToken, user, userId } = useAuth();
  const navigate = useNavigate();
  const [clerkToken, setClerkToken] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  
  const token = propToken || clerkToken;
  
  const [userPosts, setUserPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedPosts, setExpandedPosts] = useState({});
  const [deletingId, setDeletingId] = useState(null);
  const [likedPosts, setLikedPosts] = useState({});

  const API_URL = 'http://localhost:5000/forum';

  useEffect(() => {
    const fetchToken = async () => {
      try {
        const token = await getToken();
        setClerkToken(token);
        setCurrentUserId(userId);
      } catch (error) {
        console.error('[PROFILE] Error fetching token:', error);
      }
    };
    
    if (!propToken) {
      fetchToken();
    } else {
      setCurrentUserId(userId);
    }
  }, [getToken, propToken, userId]);

  const fetchUserPosts = async () => {
    if (!token) {
      console.error('[PROFILE] Cannot fetch posts: No token available');
      setIsLoading(false);
      return;
    }
    
    try {
      const res = await fetch(`${API_URL}/user/posts`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });

      if (!res.ok) {
        console.error('Failed to fetch user posts', res.status);
        setIsLoading(false);
        return;
      }

      const data = await res.json();
      
      const postsWithReplies = await Promise.all(
        data.map(async (post) => {
          try {
            const repliesRes = await fetch(`${API_URL}/posts/${post._id}/replies`, {
              headers: { 
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
            });

            if (!repliesRes.ok) {
              return { ...post, replies: [] };
            }

            const replies = await repliesRes.json();
            
            const repliesWithComments = await Promise.all(
              replies.map(async (reply) => {
                return { ...reply, comments: [] };
              })
            );

            return { ...post, replies: repliesWithComments };
          } catch (err) {
            console.error('Error fetching replies:', err);
            return { ...post, replies: [] };
          }
        })
      );

      setUserPosts(postsWithReplies);

      const initialLikes = {};
      postsWithReplies.forEach(post => {
        initialLikes[post._id] = post.likes?.includes(currentUserId) || false;
      });
      setLikedPosts(initialLikes);

    } catch (err) {
      console.error('Error fetching user posts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchUserPosts();
      const interval = setInterval(fetchUserPosts, 5000);
      return () => clearInterval(interval);
    }
  }, [token]);

  const handleDeletePost = async (postId) => {
    if (!window.confirm('Are you sure you want to delete this post? This action cannot be undone.')) {
      return;
    }

    setDeletingId(postId);
    try {
      const res = await fetch(`${API_URL}/posts/${postId}`, {
        method: 'DELETE',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      if (res.ok) {
        setUserPosts(prevPosts => prevPosts.filter(p => p._id !== postId));
      } else {
        alert('Failed to delete post');
      }
    } catch (err) {
      console.error('Error deleting post:', err);
      alert('Error deleting post');
    } finally {
      setDeletingId(null);
    }
  };

  const handleLikePost = async (postId) => {
    const isLiked = likedPosts[postId];
    const endpoint = isLiked ? 'unlike' : 'like';

    // Optimistic UI update
    setLikedPosts(prev => ({ ...prev, [postId]: !isLiked }));
    setUserPosts(prev =>
      prev.map(p =>
        p._id === postId
          ? {
              ...p,
              likes: isLiked
                ? p.likes.filter(id => id !== currentUserId)
                : [...(p.likes || []), currentUserId],
            }
          : p
      )
    );

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        // Revert on failure
        setLikedPosts(prev => ({ ...prev, [postId]: isLiked }));
        setUserPosts(prev =>
          prev.map(p =>
            p._id === postId
              ? {
                  ...p,
                  likes: isLiked
                    ? [...(p.likes || []), currentUserId]
                    : p.likes.filter(id => id !== currentUserId),
                }
              : p
          )
        );
      }
    } catch (err) {
      console.error('Error toggling like:', err);
      setLikedPosts(prev => ({ ...prev, [postId]: isLiked }));
      setUserPosts(prev =>
        prev.map(p =>
          p._id === postId
            ? {
                ...p,
                likes: isLiked
                  ? [...(p.likes || []), currentUserId]
                  : p.likes.filter(id => id !== currentUserId),
              }
            : p
        )
      );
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

  if (!token) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Please Sign In</h2>
          <p className="text-gray-600 mb-6">You need to be signed in to view your profile.</p>
          <button
            onClick={() => navigate('/forum')}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-full transition-colors"
          >
            Go to Forum
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      {/* Navigation */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/forum')}
            className="p-2 hover:bg-gray-200 rounded-full transition-colors"
          >
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-3xl font-bold text-gray-900">My Posts</h1>
        </div>
      </div>

      {/* User Profile Card */}
      <div className="mb-8 bg-white rounded-2xl shadow-md p-6 border border-gray-100">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-2xl">
            {user?.firstName?.charAt(0) || 'U'}
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {user?.firstName} {user?.lastName}
            </h2>
            <p className="text-gray-600">
              {user?.emailAddresses?.[0]?.emailAddress}
            </p>
            <p className="text-sm text-gray-500 mt-2">
              {userPosts.length} post{userPosts.length !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
      </div>

      {/* User Posts */}
      <div className="space-y-6">
        {isLoading ? (
          <div className="text-center py-12">
            <div className="inline-block">
              <svg className="animate-spin h-8 w-8 text-blue-600" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            </div>
            <p className="mt-4 text-gray-600">Loading your posts...</p>
          </div>
        ) : userPosts.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-gray-400 mb-4">
              <MessageCircle size={48} className="mx-auto opacity-50" />
            </div>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">No posts yet</h3>
            <p className="text-gray-500 mb-6">Start sharing your thoughts in the community forum!</p>
            <button
              onClick={() => navigate('/forum')}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-full transition-colors"
            >
              Go to Forum
            </button>
          </div>
        ) : (
          userPosts.map(post => {
            const isExpanded = expandedPosts[post._id];
            const isLiked = likedPosts[post._id] || false;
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
                        {user?.firstName?.charAt(0) || 'U'}
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900">
                          {user?.firstName} {user?.lastName}
                        </h3>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <Clock size={14} />
                          <span>{formatTime(post.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => handleDeletePost(post._id)}
                      disabled={deletingId === post._id}
                      className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-50 transition-colors disabled:opacity-50"
                      title="Delete post"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>

                  {/* Post Content */}
                  <div className="mb-4">
                    <p className="text-gray-800 text-lg whitespace-pre-wrap break-words">
                      {post.content}
                    </p>
                    {post.imageUrl && (
                      <img 
                        src={post.imageUrl} 
                        alt="Post" 
                        className="mt-4 w-full h-96 object-cover rounded-lg"
                      />
                    )}
                  </div>

                  {/* Post Stats */}
                  <div className="flex items-center gap-6 text-sm mb-4">
                    {/* Like Button */}
                    <button
                      onClick={() => handleLikePost(post._id)}
                      className="flex items-center gap-1 group transition-colors"
                    >
                      <Heart
                        size={18}
                        className={`transition-all duration-200 ${
                          isLiked ? 'text-red-500 scale-110' : 'text-gray-400 group-hover:text-red-400'
                        }`}
                        fill={isLiked ? 'currentColor' : 'none'}
                      />
                      <span className={`transition-colors duration-200 ${isLiked ? 'text-red-500 font-medium' : 'text-gray-500'}`}>
                        {postLikes} like{postLikes !== 1 ? 's' : ''}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 text-gray-500">
                      <MessageCircle size={16} className="text-blue-500" />
                      <span>{postReplies} repl{postReplies !== 1 ? 'ies' : 'y'}</span>
                    </div>
                  </div>

                  {/* Expand Button */}
                  <button
                    onClick={() => togglePost(post._id)}
                    className="w-full pt-4 border-t border-gray-100 text-blue-600 hover:text-blue-700 font-medium text-center py-2 transition-colors"
                  >
                    {isExpanded ? 'Hide Replies' : 'View Replies'}
                  </button>
                </div>

                {/* Replies Section */}
                {isExpanded && (
                  <div className="bg-gray-50 border-t border-gray-100 p-6">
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
                            
                            <p className="text-gray-700">{reply.content}</p>
                            
                            {reply.comments?.length > 0 && (
                              <div className="ml-10 mt-3 space-y-2 border-t border-gray-200 pt-3">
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
                        <p>No replies yet</p>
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

export default UserProfilePage;