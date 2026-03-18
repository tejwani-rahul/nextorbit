import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { Heart, MessageCircle, Clock, Send, MoreVertical, ThumbsUp, Share2, Bookmark, Image, Trash2, ArrowLeft, X, Edit } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const ForumFeed = ({ token: propToken }) => {
  // Get auth from Clerk
  const { getToken, userId } = useAuth();
  const navigate = useNavigate();
  const [clerkToken, setClerkToken] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [currentMongoUserId, setCurrentMongoUserId] = useState(null);
  
  // Use either prop token or fetch from Clerk
  const token = propToken || clerkToken;
  
  const [posts, setPosts] = useState([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostImage, setNewPostImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [likeSubmitting, setLikeSubmitting] = useState({});
  const [expandedPosts, setExpandedPosts] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [replyInputs, setReplyInputs] = useState({});
  const [deletingId, setDeletingId] = useState(null);
  // Like users modal
  const [showLikesModal, setShowLikesModal] = useState(false);
  const [selectedPostForLikes, setSelectedPostForLikes] = useState(null);
  const [likesUsers, setLikesUsers] = useState([]);
  const [likesLoading, setLikesLoading] = useState(false);
  // Edit post
  const [editingPostId, setEditingPostId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editImage, setEditImage] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState(null);
  const textareaRef = useRef(null);
  const imageInputRef = useRef(null);
  const editImageInputRef = useRef(null);

  // Backend forum URL
  const API_URL = 'http://localhost:5000/forum';

  const resolveUrl = (url) => {
    if (!url) return null;
    try {
      if (url.startsWith('http://') || url.startsWith('https://')) return url;
      const origin = 'http://localhost:5000';
      if (url.startsWith('/')) return `${origin}${url}`;
      return `${origin}/${url}`;
    } catch (e) {
      return url;
    }
  };

  // Helper function to safely compare user IDs (handles ObjectId, strings, and multiple auth types)
  const areUserIdsEqual = (id1, id2) => {
    if (!id1 || !id2) return false;
    
    // Convert both to strings for comparison (handles MongoDB ObjectId)
    const str1 = typeof id1 === 'string' ? id1 : id1?.toString?.() || String(id1);
    const str2 = typeof id2 === 'string' ? id2 : id2?.toString?.() || String(id2);
    
    return str1 === str2;
  };

  // Fetch token from Clerk if not provided as prop
  useEffect(() => {
    const fetchToken = async () => {
      try {
        const token = await getToken();
        setClerkToken(token);
        setCurrentUserId(userId);
        
        // Fetch current user's MongoDB ID
        if (token) {
          const res = await fetch('http://localhost:5000/auth/me', {
            headers: { 
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
          });
          if (res.ok) {
            const data = await res.json();
            if (data.user?._id) {
              setCurrentMongoUserId(data.user._id);
              console.log('[FORUM] Current MongoDB user ID:', data.user._id);
            }
          }
        }
        
        // Fetch current user's MongoDB ID
        if (token) {
          const res = await fetch('http://localhost:5000/auth/me', {
            headers: { 
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
          });
          if (res.ok) {
            const data = await res.json();
            if (data.user?._id) {
              setCurrentMongoUserId(data.user._id);
              console.log('[FORUM] Current MongoDB user ID:', data.user._id);
            }
          }
        }
      } catch (error) {
        console.error('[FORUM] Error fetching token:', error);
      }
    };
    
    if (!propToken) {
      fetchToken();
    }
  }, [getToken, propToken, userId]);

  // Fetch all posts
  const fetchPosts = async () => {
    if (!token) {
      console.error('[FORUM] Cannot fetch posts: No token available');
      return;
    }
    
    try {
     const res = await fetch(`${API_URL}/posts?ts=${Date.now()}`, {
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

  // Share a post (creates a shared post referencing the original)
  const handleSharePost = async (postId) => {
    if (!token) {
      alert('Please sign in to share posts');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: '' })
      });

      if (res.ok) {
        const sharedPost = await res.json();
        setPosts(prev => [sharedPost, ...prev]);
      } else {
        console.error('Failed to share post', res.status);
      }
    } catch (err) {
      console.error('Error sharing post:', err);
    }
  };

  // Initial fetch + polling for real-time updates
  useEffect(() => {
    if (token) {
      fetchPosts();
      const interval = setInterval(fetchPosts, 5000); // Refresh every 5 seconds
      return () => clearInterval(interval);
    }
  }, [token]);

  // Handle image selection
  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setNewPostImage(event.target.result);
        setImagePreview(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Remove selected image
  const removeImage = () => {
    setNewPostImage(null);
    setImagePreview(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  // Create new post with image support
  const handleCreatePost = async () => {
    if (!token) {
      alert('Please sign in to create a post');
      return;
    }
    
    if (!newPostContent.trim() || isSubmitting) return;
    
    setIsSubmitting(true);

    try {
      // If there's a file selected, upload it first
      let imageUrl = null;
      const file = imageInputRef.current?.files?.[0];
      if (file) {
        const fd = new FormData();
        fd.append('image', file);
        const up = await fetch(`${API_URL}/upload`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: fd
        });
        if (!up.ok) throw new Error('Image upload failed');
        const upData = await up.json();
        imageUrl = upData.url;
      }

      const res = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          title: 'New Post',
          content: newPostContent,
          imageUrl
        }),
      });

      if (res.ok) {
        const newPost = await res.json();
        console.log('[FORUM] Created post:', newPost);
        
        // Add to beginning of posts array
        setPosts(prevPosts => [newPost, ...prevPosts]);
        setNewPostContent('');
        removeImage();
        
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
    
    // Prevent duplicate submissions
    if (likeSubmitting[postId]) {
      return;
    }
    
    try {
      setLikeSubmitting(prev => ({ ...prev, [postId]: true }));
      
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
      } else {
        console.error('Error liking post:', res.status);
        alert('Failed to like post. Please try again.');
      }
    } catch (err) {
      console.error('Error liking post:', err);
      alert('Error liking post: ' + err.message);
    } finally {
      setLikeSubmitting(prev => ({ ...prev, [postId]: false }));
    }
  };

  // Fetch and display users who liked a post
  const handleFetchLikes = async (postId, postData) => {
    if (!postData.likes || postData.likes.length === 0) {
      alert('No likes yet');
      return;
    }
    
    setLikesLoading(true);
    try {
      const res = await fetch(`${API_URL}/posts/${postId}/likes`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      if (res.ok) {
        const data = await res.json();
        setLikesUsers(data.users || []);
        setSelectedPostForLikes(postId);
        setShowLikesModal(true);
      } else {
        alert('Failed to fetch likes');
      }
    } catch (err) {
      console.error('Error fetching likes:', err);
      alert('Error fetching likes: ' + err.message);
    } finally {
      setLikesLoading(false);
    }
  };

  // Open edit modal for a post
  const handleEditPost = (post) => {
  // Try MongoDB ID first, fall back to Clerk ID comparison
  const isAuthor = currentMongoUserId
    ? areUserIdsEqual(post.authorId?._id, currentMongoUserId)
    : post.authorId?.clerkUserId === userId;

  if (!isAuthor) {
    alert('You can only edit your own posts');
    return;
  }

  setEditingPostId(post._id);
  setEditContent(post.content);
  setEditImage(null);
  setEditImagePreview(post.imageUrl ? resolveUrl(post.imageUrl) : null);
};

  // Save edited post
  const handleSaveEdit = async () => {
    if (!token) {
      alert('Please sign in');
      return;
    }
    
    if (!editContent.trim()) {
      alert('Post content cannot be empty');
      return;
    }
    
    try {
      // If a new image is selected, upload it first
      let imageUrl = null;
      
      if (editImage) {
        const fd = new FormData();
        fd.append('image', editImage);
        const uploadRes = await fetch(`${API_URL}/upload`, {
          method: 'POST',
          credentials: 'include',
          headers: { Authorization: `Bearer ${token}` },
          body: fd
        });
        
        if (!uploadRes.ok) {
          throw new Error('Image upload failed');
        }
        
        const uploadData = await uploadRes.json();
        imageUrl = uploadData.url;
      } else if (editImagePreview?.startsWith('http')) {
        // Keep existing image if it's an HTTP URL (original image)
        imageUrl = editImagePreview;
      }
      
      // Update post
      const res = await fetch(`${API_URL}/posts/${editingPostId}`, {
        method: 'PUT',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          content: editContent,
          imageUrl: imageUrl
        })
      });
      
      if (res.ok) {
        const updatedPost = await res.json();
        setPosts(prevPosts => 
          prevPosts.map(p => p._id === editingPostId ? updatedPost : p)
        );
        
        // Close edit modal
        setEditingPostId(null);
        setEditContent('');
        setEditImage(null);
        setEditImagePreview(null);
        alert('Post updated successfully');
      } else {
        alert('Failed to update post');
      }
    } catch (err) {
      console.error('Error saving post:', err);
      alert('Error saving post: ' + err.message);
    }
  };

  // Handle image selection for edit
  const handleImageSelectForEdit = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setEditImagePreview(event.target.result);
        setEditImage(file);
      };
      reader.readAsDataURL(file);
    }
  };

  // Remove the edit image preview
  const removeEditImage = () => {
    setEditImagePreview(null);
    setEditImage(null);
    if (editImageInputRef.current) {
      editImageInputRef.current.value = '';
    }
  };

  // Delete post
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
        setPosts(prevPosts => prevPosts.filter(p => p._id !== postId));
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

  // Delete reply
  const handleDeleteReply = async (postId, replyId) => {
    if (!window.confirm('Delete this reply?')) {
      return;
    }

    setDeletingId(replyId);
    try {
      const res = await fetch(`${API_URL}/replies/${replyId}`, {
        method: 'DELETE',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      if (res.ok) {
        setPosts(prevPosts =>
          prevPosts.map(post => {
            if (post._id === postId) {
              return {
                ...post,
                replies: post.replies.filter(r => r._id !== replyId)
              };
            }
            return post;
          })
        );
      }
    } catch (err) {
      console.error('Error deleting reply:', err);
    } finally {
      setDeletingId(null);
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

  // Delete comment
  const handleDeleteComment = async (postId, replyId, commentId) => {
    if (!window.confirm('Delete this comment?')) {
      return;
    }

    setDeletingId(commentId);
    try {
      const res = await fetch(`${API_URL}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      if (res.ok) {
        setPosts(prevPosts =>
          prevPosts.map(post => {
            if (post._id === postId) {
              return {
                ...post,
                replies: post.replies?.map(reply => {
                  if (reply._id === replyId) {
                    return {
                      ...reply,
                      comments: reply.comments.filter(c => c._id !== commentId)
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
      console.error('Error deleting comment:', err);
    } finally {
      setDeletingId(null);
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
      {/* Navigation */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 hover:bg-gray-200 rounded-full transition-colors"
          >
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-3xl font-bold text-gray-900">Community Forum</h1>
        </div>
        <button
          onClick={() => navigate('/profile')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-full transition-colors"
        >
          My Posts
        </button>
      </div>

      {/* Create Post Card */}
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
            
            {/* Image Preview */}
            {imagePreview && (
              <div className="relative mt-4 mb-4">
                <img 
                  src={imagePreview} 
                  alt="Preview" 
                  className="w-full h-48 object-cover rounded-lg"
                />
                <button
                  onClick={removeImage}
                  className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white rounded-full p-2 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
            
            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                  disabled={!token}
                />
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-full transition-colors disabled:opacity-50"
                  disabled={!token}
                  title="Upload image"
                >
                  <Image size={20} />
                </button>
                <span className="text-sm text-gray-500">{newPostContent.length}/500</span>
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

      {/* Posts List - Real-time Feed */}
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
            const isPostAuthor = post.authorId?._id === currentMongoUserId;
            
            return (
              <div 
                key={post._id} 
                className="bg-white rounded-2xl shadow-md overflow-hidden border border-gray-100 hover:shadow-lg transition-shadow duration-300"
              >
                {/* Post Header */}
                <div className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div>
                        {post.authorId?.profilePhoto ? (
                          <img src={resolveUrl(post.authorId.profilePhoto)} alt="avatar" className="w-10 h-10 rounded-full object-cover" />
                        ) : (
                          <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                            {post.authorId?.fullName?.charAt(0) || 'U'}
                          </div>
                        )}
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
                    
                    {isPostAuthor && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEditPost(post)}
                          className="text-blue-500 hover:text-blue-700 p-1 rounded-full hover:bg-blue-50 transition-colors"
                          title="Edit post"
                        >
                          <Edit size={20} />
                        </button>
                        <button
                          onClick={() => handleDeletePost(post._id)}
                          disabled={deletingId === post._id}
                          className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-50 transition-colors disabled:opacity-50"
                          title="Delete post"
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Post Content */}
                  <div className="mb-4">
                    <p className="text-gray-800 text-lg whitespace-pre-wrap break-words">
                      {post.content}
                    </p>
                    {post.imageUrl && (
                      <img 
                        src={resolveUrl(post.imageUrl)} 
                        alt="Post" 
                        className="mt-4 w-full h-96 object-cover rounded-lg"
                      />
                    )}
                    {/* If this is a shared post, show original post preview */}
                    {post.isShared && post.sharedFrom && (
                      <div className="mt-4 p-4 border border-gray-200 rounded-lg bg-gray-50">
                        <div className="flex items-start gap-3 mb-2">
                          {post.sharedFrom.authorId?.profilePhoto ? (
                            <img src={resolveUrl(post.sharedFrom.authorId.profilePhoto)} alt="orig" className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <div className="w-8 h-8 bg-gradient-to-br from-gray-400 to-gray-600 rounded-full flex items-center justify-center text-white text-xs font-semibold">{post.sharedFrom.authorId?.fullName?.charAt(0) || 'U'}</div>
                          )}
                          <div>
                            <div className="text-sm font-medium text-gray-900">{post.sharedFrom.authorId?.fullName || 'Original'}</div>
                            <div className="text-xs text-gray-500">{formatTime(post.sharedFrom.createdAt)}</div>
                          </div>
                        </div>
                        <div className="text-sm text-gray-700">
                          {post.sharedFrom.content}
                        </div>
                        {post.sharedFrom.imageUrl && (
                          <img src={resolveUrl(post.sharedFrom.imageUrl)} alt="shared" className="mt-3 w-full h-56 object-cover rounded-md" />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Post Stats */}
                  <div className="flex items-center gap-6 text-sm text-gray-500 mb-4">
                    <div 
                      onClick={() => handleFetchLikes(post._id, post)}
                      className="flex items-center gap-1 hover:text-red-500 cursor-pointer transition-colors"
                    >
                      <Heart size={16} className="text-red-500" />
                      <span className="hover:underline">{postLikes} like{postLikes !== 1 ? 's' : ''}</span>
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
                      disabled={likeSubmitting[post._id]}
                      className={`flex-1 flex items-center justify-center gap-2 py-3 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        post.likes?.some(like => like === currentMongoUserId) 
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
                    
                    <button onClick={() => handleSharePost(post._id)} className="flex-1 flex items-center justify-center gap-2 py-3 text-gray-600 hover:text-green-600 hover:bg-gray-50 transition-colors">
                      <Share2 size={20} />
                      <span>Share</span>
                    </button>
                  </div>
                </div>

                {/* Replies Section */}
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
                        {post.replies.map(reply => {
                          const isReplyAuthor = reply.authorId?._id === currentUserId || reply.authorId?.id === currentUserId;
                          
                          return (
                            <div key={reply._id} className="bg-white rounded-xl p-4 border border-gray-200">
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <div>
                                    {reply.authorId?.profilePhoto ? (
                                      <img src={resolveUrl(reply.authorId.profilePhoto)} alt="ravatar" className="w-8 h-8 rounded-full object-cover" />
                                    ) : (
                                      <div className="w-8 h-8 bg-gradient-to-br from-green-400 to-green-600 rounded-full flex items-center justify-center text-white text-sm font-semibold">
                                        {reply.authorId?.fullName?.charAt(0) || 'U'}
                                      </div>
                                    )}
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
                                
                                {isReplyAuthor && (
                                  <button
                                    onClick={() => handleDeleteReply(post._id, reply._id)}
                                    disabled={deletingId === reply._id}
                                    className="text-red-500 hover:text-red-700 p-1 transition-colors disabled:opacity-50"
                                    title="Delete reply"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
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
                                  {reply.comments.map(comment => {
                                    const isCommentAuthor = comment.authorId?._id === currentUserId || comment.authorId?.id === currentUserId;
                                    
                                    return (
                                      <div key={comment._id} className="bg-gray-50 rounded-lg p-3">
                                        <div className="flex items-center justify-between mb-1">
                                          <div className="flex items-center gap-2">
                                            <div>
                                              {comment.authorId?.profilePhoto ? (
                                                <img src={resolveUrl(comment.authorId.profilePhoto)} alt="cavatar" className="w-6 h-6 rounded-full object-cover" />
                                              ) : (
                                                <div className="w-6 h-6 bg-gradient-to-br from-purple-400 to-purple-600 rounded-full flex items-center justify-center text-white text-xs font-semibold">
                                                  {comment.authorId?.fullName?.charAt(0) || 'U'}
                                                </div>
                                              )}
                                            </div>
                                            <span className="font-medium text-sm text-gray-900">
                                              {comment.authorId?.fullName || 'Anonymous'}
                                            </span>
                                            <span className="text-xs text-gray-500">
                                              {formatTime(comment.createdAt)}
                                            </span>
                                          </div>
                                          
                                          {isCommentAuthor && (
                                            <button
                                              onClick={() => handleDeleteComment(post._id, reply._id, comment._id)}
                                              disabled={deletingId === comment._id}
                                              className="text-red-500 hover:text-red-700 p-0.5 transition-colors disabled:opacity-50"
                                              title="Delete comment"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          )}
                                        </div>
                                        <p className="text-sm text-gray-700">{comment.content}</p>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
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

        {/* Likes Modal */}
        {showLikesModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-96 overflow-y-auto">
              <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
                <h3 className="font-bold text-lg text-gray-900">
                  {likesUsers.length} {likesUsers.length === 1 ? 'Like' : 'Likes'}
                </h3>
                <button
                  onClick={() => setShowLikesModal(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="divide-y divide-gray-200">
                {likesUsers.map((user) => (
                  <div key={user._id} className="px-6 py-3 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                      {user.profilePhoto ? (
                        <img 
                          src={user.profilePhoto.startsWith('http') ? user.profilePhoto : `http://localhost:5000${user.profilePhoto}`}
                          alt={user.fullName}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                          {user.fullName?.split(' ').map(n => n[0]).join('')}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-gray-900">{user.fullName}</p>
                        <p className="text-xs text-gray-500">{user.email}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Edit Post Modal */}
        {editingPostId && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-96 overflow-y-auto">
              <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
                <h3 className="font-bold text-lg text-gray-900">Edit Post</h3>
                <button
                  onClick={() => {
                    setEditingPostId(null);
                    setEditContent('');
                    setEditImage(null);
                    setEditImagePreview(null);
                  }}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="p-6 space-y-4">
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="Edit your post content..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  rows="4"
                />
                
                {editImagePreview && (
                  <div className="relative">
                    <img 
                      src={editImagePreview}
                      alt="Edit preview"
                      className="w-full max-h-40 object-contain rounded-lg"
                    />
                    <button
                      onClick={removeEditImage}
                      className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 transition-colors"
                      title="Remove image"
                    >
                      <X size={18} />
                    </button>
                  </div>
                )}
                
                <div>
                  <label className="flex items-center gap-2 px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-blue-500 transition-colors">
                    <Image size={18} className="text-gray-600" />
                    <span className="text-sm font-medium text-gray-600">Change Image</span>
                    <input
                      ref={editImageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelectForEdit}
                      className="hidden"
                    />
                  </label>
                </div>
                
                <div className="flex gap-3 pt-4">
                  <button
                    onClick={() => {
                      setEditingPostId(null);
                      setEditContent('');
                      setEditImage(null);
                      setEditImagePreview(null);
                    }}
                    className="flex-1 px-4 py-2.5 border-2 border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-blue-500 to-blue-600 text-white font-semibold rounded-lg hover:from-blue-600 hover:to-blue-700 transition-all duration-200 hover:shadow-lg"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ForumFeed;
