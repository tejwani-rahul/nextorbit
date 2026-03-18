import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { Heart, MessageCircle, Clock, ThumbsUp, Share2, Image as ImageIcon, Trash2, X, Edit } from 'lucide-react';

const CommunityForum = ({ token: propToken }) => {
  // Get auth from Clerk
  const { getToken, userId } = useAuth();
  const { user: mongoUser } = useAuth();
  const [clerkToken, setClerkToken] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [currentMongoUserId, setCurrentMongoUserId] = useState(null);
  const currentUserProfile = mongoUser || {};
  
  // Use either prop token or fetch from Clerk
  const token = propToken || clerkToken;
  
  const [posts, setPosts] = useState([]);
  const [userPosts, setUserPosts] = useState([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostImage, setNewPostImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [likeSubmitting, setLikeSubmitting] = useState({});
  const [expandedPosts, setExpandedPosts] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [replyInputs, setReplyInputs] = useState({});
  const [deletingId, setDeletingId] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' or 'myPosts'
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePostId, setSharePostId] = useState(null);
  const [shareText, setShareText] = useState('');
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

  // URL resolver for images and profile photos
  const resolveUrl = (url) => {
    if (!url) return null;
    try {
      // If it's already a full URL, return as is
      if (url.startsWith('http://') || url.startsWith('https://')) {
        console.log('[IMAGE] Using full URL:', url);
        return url;
      }
      // If it starts with /uploads, prepend the origin
      if (url.includes('uploads')) {
        const origin = 'http://localhost:5000';
        const finalUrl = url.startsWith('/') ? `${origin}${url}` : `${origin}/${url}`;
        console.log('[IMAGE] Resolved URL:', finalUrl);
        return finalUrl;
      }
      // Default: prepend origin if not already there
      const origin = 'http://localhost:5000';
      const finalUrl = url.startsWith('/') ? `${origin}${url}` : `${origin}/${url}`;
      console.log('[IMAGE] Resolved URL (default):', finalUrl);
      return finalUrl;
    } catch (e) {
      console.error('[IMAGE] Error resolving URL:', e, 'Original:', url);
      return url;
    }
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
      const res = await fetch(`${API_URL}/posts`, {
        credentials: 'include',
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

  // Fetch user's posts
  const fetchUserPosts = async () => {
    if (!token) {
      console.error('[FORUM] Cannot fetch user posts: No token available');
      return;
    }
    
    try {
      const res = await fetch(`${API_URL}/user/posts`, {
        credentials: 'include',
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });

      if (!res.ok) {
        console.error('Failed to fetch user posts', res.status);
        return;
      }

      const data = await res.json();
      console.log('[FORUM] Fetched user posts:', data.length);
      setUserPosts(data);
    } catch (err) {
      console.error('Error fetching user posts:', err);
    }
  };

  // Initial fetch + polling
  useEffect(() => {
    if (token) {
      if (activeTab === 'all') {
        fetchPosts();
      } else {
        fetchUserPosts();
      }
      const interval = setInterval(() => {
        if (activeTab === 'all') {
          fetchPosts();
        } else {
          fetchUserPosts();
        }
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [token, activeTab]);

  // Create new post - FIXED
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
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: fd
        });
        if (!up.ok) {
          const errMsg = await up.text();
          throw new Error(`Image upload failed: ${errMsg}`);
        }
        const upData = await up.json();
        imageUrl = upData.url;
        console.log('[FORUM] Image uploaded:', imageUrl);
      }

      const res = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        credentials: 'include',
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
        
        // Also add to user posts if current user is the author
        if (newPost.authorId?.clerkUserId === userId) {
          setUserPosts(prevPosts => [newPost, ...prevPosts]);
        }
        
        setNewPostContent('');
        removeImage();
        
        // Clear and focus textarea
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
        
        // Refetch all posts immediately to ensure all users see the new image and post
        console.log('[FORUM] Refetching posts after image upload...');
        setTimeout(() => fetchPosts(), 300);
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

  // Handle image selection
  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setImagePreview(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Remove selected image
  const removeImage = () => {
    setImagePreview(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  // Share a post - opens modal for user to add text before sharing
  const handleSharePost = (postId) => {
    if (!token) { 
      alert('Please sign in to share posts'); 
      return; 
    }
    // Open the share modal
    setSharePostId(postId);
    setShareText('');
    setShowShareModal(true);
  };

  // Confirm share - sends the share request with user's added text
  const confirmShare = async () => {
    if (!sharePostId) {
      console.error('[SHARE] No post ID provided');
      alert('Error: Post ID missing');
      return;
    }
    
    if (!token) {
      console.error('[SHARE] No token available');
      alert('Error: Not authenticated. Please sign in again.');
      return;
    }
    
    try {
      console.log('[SHARE] Sharing post:', sharePostId, 'with text:', shareText);
      console.log('[SHARE] Using token:', token.substring(0, 20) + '...');
      console.log('[SHARE] API URL:', `${API_URL}/posts/${sharePostId}/share`);
      
      const fetchUrl = `${API_URL}/posts/${sharePostId}/share`;
      const fetchOptions = {
        method: 'POST',
        credentials: 'include',
        headers: { 
          'Content-Type': 'application/json', 
          Authorization: `Bearer ${token}`,
          'Cache-Control': 'no-cache'
        },
        body: JSON.stringify({ content: shareText })
      };
      
      console.log('[SHARE] Fetch options:', fetchOptions);
      
      const res = await fetch(fetchUrl, fetchOptions);
      
      console.log('[SHARE] Response received. Status:', res.status, 'StatusText:', res.statusText);
      console.log('[SHARE] Response headers - Content-Type:', res.headers.get('Content-Type'));
      
      if (!res.ok) {
        const contentType = res.headers.get('Content-Type') || '';
        let errorBody = '';
        
        try {
          if (contentType.includes('application/json')) {
            const errorJson = await res.json();
            errorBody = JSON.stringify(errorJson, null, 2);
          } else {
            errorBody = await res.text();
          }
        } catch (parseErr) {
          errorBody = 'Unable to parse error response';
        }
        
        console.error('[SHARE] Failed - Status:', res.status, 'StatusText:', res.statusText, 'Body:', errorBody);
        alert(`Failed to share post:\nStatus: ${res.status}\nError: ${errorBody}`);
        return;
      }
      
      const shared = await res.json();
      console.log('[FORUM] Shared post:', shared);
      setPosts(prev => [shared, ...prev]);
      
      // Also add to user posts if current user is the sharer
      if (shared.authorId?.clerkUserId === userId) {
        setUserPosts(prev => [shared, ...prev]);
      }
      
      // Close modal and reset
      setShowShareModal(false);
      setSharePostId(null);
      setShareText('');
      alert('Post shared successfully!');
    } catch (err) {
      console.error('[SHARE] Fetch error - Type:', err.name, 'Message:', err.message);
      console.error('[SHARE] Full error:', err);
      
      if (err.message.includes('Failed to fetch')) {
        alert('Network error: Unable to reach the server. Check:\n1. Backend is running on port 5000\n2. Network/firewall allows localhost:5000\n3. CORS is properly configured');
      } else {
        alert('Error sharing post: ' + err.message);
      }
    }
  };

  // Delete post (owner only)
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
        console.log('[DELETE] Post deleted successfully:', postId);
        setPosts(prevPosts => prevPosts.filter(p => p._id !== postId));
        setUserPosts(prevPosts => prevPosts.filter(p => p._id !== postId));
        alert('Post deleted successfully');
      } else {
        const error = await res.json();
        console.error('[DELETE] Failed:', error);
        alert(`Failed to delete post: ${error.message || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('[DELETE] Error:', err);
      alert(`Error deleting post: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  // Delete reply (owner only)
  const handleDeleteReply = async (postId, replyId) => {
    if (!window.confirm('Are you sure you want to delete this reply?')) {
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
        console.log('[DELETE] Reply deleted:', replyId);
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
      } else {
        const error = await res.json();
        alert(`Failed to delete reply: ${error.message || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('[DELETE] Error deleting reply:', err);
      alert(`Error deleting reply: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  // Delete comment (owner only)
  const handleDeleteComment = async (postId, replyId, commentId) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) {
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
        console.log('[DELETE] Comment deleted:', commentId);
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
      } else {
        const error = await res.json();
        alert(`Failed to delete comment: ${error.message || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('[DELETE] Error deleting comment:', err);
      alert(`Error deleting comment: ${err.message}`);
    } finally {
      setDeletingId(null);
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
        // Update the specific post in both arrays
        setPosts(prevPosts => 
          prevPosts.map(p => 
            p._id === postId ? updatedPost : p
          )
        );
        setUserPosts(prevPosts => 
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
  // Helper function to safely compare user IDs (handles ObjectId, strings, and multiple auth types)
  const areUserIdsEqual = (id1, id2) => {
    if (!id1 || !id2) return false;
    
    // Convert both to strings for comparison (handles MongoDB ObjectId)
    const str1 = typeof id1 === 'string' ? id1 : id1?.toString?.() || String(id1);
    const str2 = typeof id2 === 'string' ? id2 : id2?.toString?.() || String(id2);
    
    return str1 === str2;
  };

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
        setUserPosts(prevPosts => 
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
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Animated Header */}
      <div className="bg-white border-b border-gray-200 shadow-md">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-8">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent animate-pulse">
                🚀 Community Forum
              </h1>
            </div>
            <div className="hidden md:flex items-center gap-2 text-sm text-gray-600">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              {posts.length} posts
            </div>
          </div>
          <p className="text-gray-600 text-sm md:text-base">Connect, share ideas & collaborate with the community</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
        {/* Tab Navigation */}
        <div className="mb-8 flex gap-4 bg-white rounded-xl p-1 shadow-lg border border-gray-100">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex-1 px-6 py-3 font-semibold rounded-lg transition-all duration-300 ${
              activeTab === 'all'
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg scale-105'
                : 'text-gray-700 hover:text-gray-900 hover:bg-gray-50'
            }`}
          >
            ✨ All Posts
          </button>
          <button
            onClick={() => setActiveTab('myPosts')}
            className={`flex-1 px-6 py-3 font-semibold rounded-lg transition-all duration-300 ${
              activeTab === 'myPosts'
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg scale-105'
                : 'text-gray-700 hover:text-gray-900 hover:bg-gray-50'
            }`}
          >
            👤 My Posts
          </button>
        </div>

        {/* Create Post Card */}
        <div className="mb-8 bg-white rounded-2xl shadow-xl p-6 border border-gray-100 hover:shadow-2xl transition-shadow duration-300">
          <div className="flex items-start gap-4">
            {/* Current User Avatar - Always Visible */}
            <div className="flex-shrink-0">
              {currentUserProfile?.profilePhoto ? (
                <img 
                  src={resolveUrl(currentUserProfile.profilePhoto)} 
                  alt="my-avatar" 
                  className="w-14 h-14 rounded-full object-cover border-2 border-gradient-to-r from-blue-500 to-purple-500 shadow-md"
                />
              ) : (
                <div className="w-14 h-14 bg-blue-500 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-md">
                  {currentUserProfile?.fullName?.split(' ').map(n => n[0]).join('')}
                </div>
              )}
            </div>
            
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-700 mb-2">
                {currentUserProfile?.fullName || 'You'}
              </p>
              <textarea
                ref={textareaRef}
                value={newPostContent}
                onChange={e => setNewPostContent(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder={token ? "What's on your mind? 💭" : "Sign in to create a post"}
                className="w-full border-0 focus:ring-2 focus:ring-blue-500 resize-none text-gray-800 placeholder-gray-400 text-base rounded-xl bg-gray-50 p-4"
                rows="3"
                disabled={!token}
              />
              
              {/* Image Preview */}
              {imagePreview && (
                <div className="relative mt-4 mb-4 group">
                  <img 
                    src={imagePreview} 
                    alt="Preview" 
                    className="w-full h-40 object-cover rounded-xl shadow-md"
                  />
                  <button
                    onClick={removeImage}
                    className="absolute top-3 right-3 bg-red-500 hover:bg-red-600 text-white rounded-full p-2 transition-all duration-200 shadow-lg hover:scale-110"
                  >
                    <X size={18} />
                  </button>
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 rounded-xl transition-all duration-200"></div>
                </div>
              )}
              
              <div className="flex items-center justify-between pt-4 border-t border-gray-200 mt-4">
                <div className="flex items-center gap-3">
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
                    className="p-2.5 text-blue-600 hover:bg-blue-50 rounded-full transition-all duration-200 disabled:opacity-50 hover:scale-110"
                    disabled={!token}
                    title="Upload image"
                  >
                    <ImageIcon size={22} />
                  </button>
                  <span className="text-xs font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                    {newPostContent.length}/500
                  </span>
                </div>
                
                <button
                  onClick={handleCreatePost}
                  disabled={!newPostContent.trim() || isSubmitting || !token}
                  className={`px-8 py-2.5 rounded-full font-semibold transition-all duration-300 shadow-lg hover:shadow-xl ${
                    !newPostContent.trim() || isSubmitting || !token
                      ? 'bg-gray-300 cursor-not-allowed text-gray-500'
                      : 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white hover:scale-105'
                  }`}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Posting...
                    </span>
                  ) : !token ? 'Sign In' : 'Post Now'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Posts List */}
        <div className="space-y-6">
          {(activeTab === 'all' ? posts : userPosts).length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl shadow-lg border border-gray-100">
              <MessageCircle size={64} className="mx-auto mb-4 text-gray-300" />
              <h3 className="text-2xl font-bold text-gray-800 mb-2">
                {activeTab === 'all' ? 'No posts yet' : 'You have no posts'}
              </h3>
              <p className="text-gray-500 text-lg">
                {activeTab === 'all' 
                  ? 'Be the first to share something amazing! 🌟' 
                  : 'Start a conversation and share your ideas! ✨'}
              </p>
            </div>
          ) : (
            (activeTab === 'all' ? posts : userPosts).map((post, index) => {
              const isExpanded = expandedPosts[post._id];
              const postLikes = post.likes?.length || 0;
              const postReplies = post.replies?.length || 0;
              const isPostAuthor = post.authorId?.clerkUserId === userId;
              
              // Debug logging
              if (!isPostAuthor && post.authorId?.clerkUserId) {
                console.log('[DEBUG] Post author check:', {
                  postAuthorClerkUserId: post.authorId.clerkUserId,
                  currentClerkUserId: userId,
                  isPostAuthor,
                  match: post.authorId.clerkUserId === userId
                });
              }
              
              return (
                <div 
                  key={post._id} 
                  className="bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-2xl transition-all duration-300 hover:border-blue-200 animate-in fade-in slide-in-from-bottom-4"
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  {/* Post Header */}
                  <div className="p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="ring-2 ring-offset-2 ring-blue-200 rounded-full">
                          {post.authorId?.profilePhoto ? (
                            <img 
                              src={resolveUrl(post.authorId.profilePhoto)} 
                              alt="avatar" 
                              className="w-12 h-12 rounded-full object-cover" 
                            />
                          ) : (
                            <div className="w-12 h-12 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                              {post.authorId?.fullName?.split(' ').map(n => n[0]).join('')}
                            </div>
                          )}
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 text-base">
                            {post.authorId?.fullName || 'Anonymous User'}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-gray-500">
                            <Clock size={12} />
                            <span>{formatTime(post.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                      
                      {isPostAuthor && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleEditPost(post)}
                            className="text-blue-500 hover:text-blue-700 hover:bg-blue-50 p-2 rounded-full transition-all duration-200 hover:scale-110"
                            title="Edit this post"
                          >
                            <Edit size={20} />
                          </button>
                          <button
                            onClick={() => handleDeletePost(post._id)}
                            disabled={deletingId === post._id}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50 p-2 rounded-full transition-all duration-200 hover:scale-110 disabled:opacity-50"
                            title="Delete this post"
                          >
                            <Trash2 size={20} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Post Content */}
                    <div className="mb-4">
                      {post.isShared && (
                        <div className="mb-3 inline-flex items-center gap-2 px-4 py-1.5 bg-gradient-to-r from-green-100 to-emerald-100 text-green-800 text-xs font-bold rounded-full border border-green-300">
                          <span>🔄</span>
                          <span>Shared Post</span>
                        </div>
                      )}
                      <p className="text-gray-800 text-base leading-relaxed whitespace-pre-wrap break-words">
                        {post.content}
                      </p>
                      {post.imageUrl && (
                        <div className="mt-4 rounded-xl overflow-hidden shadow-md hover:shadow-lg transition-shadow duration-300">
                          <img 
                            src={resolveUrl(post.imageUrl)} 
                            alt="Post image"
                            onLoad={() => console.log('[IMAGE] Successfully loaded:', post.imageUrl)}
                            onError={(e) => {
                              console.error('[IMAGE] Failed to load:', post.imageUrl);
                              console.error('[IMAGE] Error details:', e);
                              e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="300"%3E%3Crect fill="%23f0f0f0" width="400" height="300"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999" font-family="sans-serif" font-size="16"%3EImage failed to load%3C/text%3E%3C/svg%3E';
                            }}
                            className="w-full max-h-96 object-contain bg-gray-100 rounded-lg hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      )}
                      {post.isShared && post.sharedFrom && (
                        <div className="mt-4 p-4 border-l-4 border-blue-400 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors duration-200">
                          <div className="flex items-start gap-3 mb-3">
                            {post.sharedFrom.authorId?.profilePhoto ? (
                              <img src={resolveUrl(post.sharedFrom.authorId.profilePhoto)} alt="orig" className="w-8 h-8 rounded-full object-cover" />
                            ) : (
                            <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                              {post.sharedFrom.authorId?.fullName?.split(' ').map(n => n[0]).join('')}
                              </div>
                            )}
                            <div>
                              <div className="text-sm font-bold text-gray-900">
                                {post.sharedFrom.authorId?.fullName || 'Original Post'}
                              </div>
                              <div className="text-xs text-gray-600">
                                {formatTime(post.sharedFrom.createdAt)}
                              </div>
                            </div>
                          </div>
                          <div className="text-sm text-gray-800 mb-2">
                            {post.sharedFrom.content}
                          </div>
                          {post.sharedFrom.imageUrl && (
  <div className="mt-3 flex justify-center">
    <img
      src={resolveUrl(post.sharedFrom.imageUrl)}
      alt="shared post image"
      className="max-w-full max-h-96 object-contain"
    />
  </div>
)}
                        </div>
                      )}
                    </div>

                    {/* Post Stats */}
                    <div className="flex items-center gap-6 text-sm text-gray-600 mb-4 px-2 py-3 bg-gray-50 rounded-lg">
                      <div 
                        onClick={() => handleFetchLikes(post._id, post)}
                        className="flex items-center gap-1.5 hover:text-red-500 transition-colors cursor-pointer"
                      >
                        <Heart size={16} className="text-red-500" />
                        <span className="font-semibold hover:underline">{postLikes}</span>
                      </div>
                      <div className="flex items-center gap-1.5 hover:text-blue-500 transition-colors cursor-pointer">
                        <MessageCircle size={16} className="text-blue-500" />
                        <span className="font-semibold">{postReplies}</span>
                      </div>
                      <div className="ml-auto text-xs">
                        {postReplies > 0 && `${postReplies} comment${postReplies !== 1 ? 's' : ''}`}
                      </div>
                    </div>

                    {/* Post Actions */}
                    <div className="flex gap-1 -mx-2 border-t border-gray-200 pt-4">
                      <button
                        onClick={() => handleLikePost(post._id)}
                        disabled={likeSubmitting[post._id]}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg font-medium transition-all duration-200 hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed ${
                          post.likes?.some(like => like === currentMongoUserId) 
                            ? 'text-red-500 bg-red-50' 
                            : 'text-gray-600 hover:text-red-500 hover:bg-red-50'
                        }`}
                      >
                        <Heart size={20} fill={post.likes?.some(like => like === currentMongoUserId) ? 'currentColor' : 'none'} />
                        <span>Like</span>
                      </button>
                      
                      <button
                        onClick={() => togglePost(post._id)}
                        className="flex-1 flex items-center justify-center gap-2 py-3 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg font-medium transition-all duration-200 hover:scale-105"
                      >
                        <MessageCircle size={20} />
                        <span>Comment</span>
                      </button>
                      
                      <button 
                        onClick={() => handleSharePost(post._id)} 
                        className="flex-1 flex items-center justify-center gap-2 py-3 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg font-medium transition-all duration-200 hover:scale-105"
                      >
                        <Share2 size={20} />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {/* Replies Section */}
                  {isExpanded && (
                    <div className="bg-gradient-to-b from-gray-50 to-white border-t border-gray-200 p-6 space-y-4">
                      {/* Reply Input */}
                      <div className="flex items-start gap-3 pb-4 border-b border-gray-200">
                        <div className="ring-2 ring-offset-1 ring-blue-200 rounded-full flex-shrink-0">
                          {currentUserProfile?.profilePhoto ? (
                            <img src={resolveUrl(currentUserProfile.profilePhoto)} alt="my-avatar" className="w-9 h-9 rounded-full object-cover" />
                          ) : (
                            <div className="w-9 h-9 bg-blue-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                              {currentUserProfile?.fullName?.split(' ').map(n => n[0]).join('')}
                            </div>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-gray-600 mb-2">
                            {currentUserProfile?.fullName || 'You'}
                          </p>
                          <input
                            type="text"
                            placeholder="Share your thoughts..."
                            value={replyInputs[post._id] || ''}
                            onChange={e => setReplyInputs({ ...replyInputs, [post._id]: e.target.value })}
                            onKeyDown={e => e.key === 'Enter' && handleAddReply(post._id)}
                            className="w-full border border-gray-300 rounded-full px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                          />
                        </div>
                      </div>

                      {/* Replies List */}
                      {post.replies?.length > 0 ? (
                        <div className="space-y-4">
                          {post.replies.map(reply => {
                            const isReplyAuthor = reply.authorId?.clerkUserId === userId;
                            
                            return (
                            <div key={reply._id} className="bg-white rounded-xl p-4 border border-gray-200 hover:border-blue-300 transition-colors duration-200">
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <div className="ring-2 ring-offset-1 ring-green-200 rounded-full">
                                    {reply.authorId?.profilePhoto ? (
                                      <img src={resolveUrl(reply.authorId.profilePhoto)} alt="ravatar" className="w-8 h-8 rounded-full object-cover" />
                                    ) : (
                                    <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                                      {reply.authorId?.fullName?.split(' ').map(n => n[0]).join('')}
                                      </div>
                                    )}
                                  </div>
                                  <div>
                                    <h4 className="font-semibold text-gray-900 text-sm">
                                      {reply.authorId?.fullName || 'Anonymous'}
                                    </h4>
                                    <div className="flex items-center gap-1 text-xs text-gray-500">
                                      <Clock size={10} />
                                      <span>{formatTime(reply.createdAt)}</span>
                                    </div>
                                  </div>
                                </div>
                                
                                {isReplyAuthor && (
                                  <button
                                    onClick={() => handleDeleteReply(post._id, reply._id)}
                                    disabled={deletingId === reply._id}
                                    className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-full transition-all duration-200 hover:scale-110 disabled:opacity-50"
                                    title="Delete this reply"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                              
                              <p className="text-gray-700 text-sm mb-3 ml-10">{reply.content}</p>
                              
                              {/* Comment Input */}
                              <div className="ml-10 mb-3">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    placeholder="Add a comment..."
                                    value={commentInputs[reply._id] || ''}
                                    onChange={e => setCommentInputs({ ...commentInputs, [reply._id]: e.target.value })}
                                    onKeyDown={e => e.key === 'Enter' && handleAddComment(reply._id, post._id)}
                                    className="flex-1 border border-gray-300 rounded-full px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                                  />
                                </div>
                              </div>

                              {/* Comments List */}
                              {reply.comments?.length > 0 && (
                                <div className="ml-10 space-y-2">
                                  {reply.comments.map(comment => {
                                    const isCommentAuthor = comment.authorId?.clerkUserId === userId;
                                    
                                    return (
                                    <div key={comment._id} className="bg-gray-100 rounded-lg p-3 hover:bg-gray-150 transition-colors duration-200">
                                      <div className="flex items-center justify-between mb-1">
                                        <div className="flex items-center gap-1.5">
                                          <div>
                                            {comment.authorId?.profilePhoto ? (
                                              <img src={resolveUrl(comment.authorId.profilePhoto)} alt="cavatar" className="w-6 h-6 rounded-full object-cover ring-1 ring-purple-200" />
                                            ) : (
                                              <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                                                {comment.authorId?.fullName?.split(' ').map(n => n[0]).join('')}
                                              </div>
                                            )}
                                          </div>
                                          <span className="font-semibold text-xs text-gray-900">
                                            {comment.authorId?.fullName || 'Anonymous'}
                                          </span>
                                          <span className="text-xs text-gray-600">
                                            · {formatTime(comment.createdAt)}
                                          </span>
                                        </div>
                                        
                                        {isCommentAuthor && (
                                          <button
                                            onClick={() => handleDeleteComment(post._id, reply._id, comment._id)}
                                            disabled={deletingId === comment._id}
                                            className="text-red-500 hover:text-red-700 hover:bg-red-50 p-0.5 rounded transition-all duration-200 hover:scale-110 disabled:opacity-50"
                                            title="Delete comment"
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        )}
                                      </div>
                                      <p className="text-xs text-gray-700 mt-1">{comment.content}</p>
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
                        <div className="text-center py-8">
                          <MessageCircle size={32} className="mx-auto mb-2 text-gray-300" />
                          <p className="text-gray-500 text-sm">No replies yet. Be the first to comment! 💬</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Share Modal */}
        {showShareModal && (
          <div className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md px-4">
            <div className="bg-white rounded-xl shadow-2xl max-h-96 overflow-y-auto">
              <div className="sticky top-0 bg-gradient-to-r from-green-500 to-emerald-500 text-white p-6 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Share2 size={24} />
                    Share This Post
                  </h2>
                  <p className="text-green-100 text-sm mt-1">Add your thoughts before sharing</p>
                </div>
                <button 
                  onClick={() => {
                    setShowShareModal(false);
                    setSharePostId(null);
                    setShareText('');
                  }}
                  className="p-1 hover:bg-green-600 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <textarea
                  value={shareText}
                  onChange={(e) => setShareText(e.target.value)}
                  placeholder="Add your comment or thoughts about this post... (optional)"
                  maxLength={500}
                  rows={4}
                  className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none text-sm"
                />
                <div className="text-xs text-gray-500 text-right">
                  {shareText.length} / 500 characters
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => {
                      setShowShareModal(false);
                      setSharePostId(null);
                      setShareText('');
                    }}
                    className="flex-1 px-4 py-2.5 border-2 border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmShare}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-green-500 to-emerald-500 text-white font-semibold rounded-lg hover:from-green-600 hover:to-emerald-600 transition-all duration-200 hover:shadow-lg flex items-center justify-center gap-2"
                  >
                    <Share2 size={16} />
                    Share
                  </button>
                </div>
              </div>
            </div>
          </div>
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
                    <ImageIcon size={18} className="text-gray-600" />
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

export default CommunityForum;