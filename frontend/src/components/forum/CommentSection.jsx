import React, { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Send, Heart, Reply, MoreHorizontal, Trash2 } from 'lucide-react';
import { incrementCommentCount, updateCommentCount } from '../../store/slices/forumSlice';
import ConfirmationModal from '../ui/ConfirmationModal';
import api from '../../api/axios';

export default function CommentSection({ postId }) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const currentUser = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();

  useEffect(() => {
    fetchComments();
  }, [postId]);

  const fetchComments = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/comments/${postId}`);
      setComments(res.data.data);
    } catch (error) {
      console.error('Failed to load comments', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      const res = await api.post(`/comments/${postId}`, {
        content: newComment
      });
      setComments([res.data.data, ...comments]);
      setNewComment('');
      
      // Update the Redux store global post commentCount
      dispatch(incrementCommentCount(postId));
    } catch (error) {
      console.error('Failed to post comment', error);
    }
  };

  const CommentItem = ({ comment, depth = 0, onDelete }) => {
    const isLiked = comment.likes?.includes(currentUser?.id) || comment.likes?.some(user => user._id === currentUser?.id || user === currentUser?.id);
    const isAuthor = Boolean(
      currentUser && comment.author && (
        currentUser._id === comment.author._id ||
        currentUser.id === comment.author._id ||
        currentUser.id === comment.author.id ||
        currentUser.clerkUserId === comment.author.clerkUserId ||
        currentUser.id === comment.author.clerkUserId
      )
    );
    
    const [isReplying, setIsReplying] = useState(false);
    const [replyContent, setReplyContent] = useState('');
    const [replies, setReplies] = useState([]);
    const [showReplies, setShowReplies] = useState(false);
    const [loadingReplies, setLoadingReplies] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

    const handleLoadReplies = async () => {
      if (showReplies) {
        setShowReplies(false);
        return;
      }
      if (replies.length > 0) {
        setShowReplies(true);
        return;
      }
      try {
        setLoadingReplies(true);
        const res = await api.get(`/comments/${postId}/replies/${comment._id || comment.id}`);
        setReplies(res.data.data);
        setShowReplies(true);
      } catch (error) {
        console.error('Failed to load replies', error);
      } finally {
        setLoadingReplies(false);
      }
    };

    const handlePostReply = async (e) => {
      e.preventDefault();
      if (!replyContent.trim()) return;

      try {
        const res = await api.post(`/comments/${postId}`, {
          content: replyContent,
          parentCommentId: comment._id || comment.id
        });
        setReplies([...replies, res.data.data]);
        
        // Optimistically update parent replyCount
        comment.replyCount = (comment.replyCount || 0) + 1;
        
        // Update the Redux store global post commentCount
        dispatch(incrementCommentCount(postId));
        
        setReplyContent('');
        setIsReplying(false);
        setShowReplies(true);
      } catch (error) {
        console.error('Failed to post reply', error);
      }
    };

    const handleDeleteComment = async () => {
      try {
        await api.delete(`/comments/${comment._id || comment.id}`);
        if (onDelete) {
          onDelete(comment._id || comment.id);
        }
        dispatch(updateCommentCount({ postId, delta: -1 }));
      } catch (error) {
        console.error('Failed to delete comment', error);
      }
    };

    return (
      <div className={`flex gap-3 mb-4 ${depth > 0 ? 'mt-4 border-l-2 border-slate-100 pl-4' : ''}`}>
        <img 
          src={comment.author?.profilePhoto || `https://ui-avatars.com/api/?name=${comment.author?.fullName}`} 
          alt="Avatar"
          className="w-8 h-8 rounded-full flex-shrink-0"
        />
        <div className="flex-1">
          <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 relative group">
            <div className="flex items-center justify-between mb-1">
              <span className="font-semibold text-sm text-slate-900">{comment.author?.fullName}</span>
            </div>
            <p className="text-slate-700 text-sm whitespace-pre-wrap">{comment.content}</p>
          </div>
          
          <div className="flex items-center gap-4 mt-1.5 ml-2 text-xs font-medium text-slate-500">
            <button className={`hover:text-rose-500 transition-colors ${isLiked ? 'text-rose-500' : ''}`}>
              Like {comment.likes?.length > 0 && `(${comment.likes.length})`}
            </button>
            <button 
              onClick={() => setIsReplying(!isReplying)}
              className="hover:text-indigo-600 transition-colors"
            >
              Reply
            </button>
            {isAuthor && (
              <button 
                onClick={() => setIsDeleteModalOpen(true)}
                className="hover:text-rose-600 transition-colors"
              >
                Delete
              </button>
            )}
            {comment.replyCount > 0 && (
              <button 
                onClick={handleLoadReplies}
                className="hover:text-indigo-600 transition-colors flex items-center gap-1"
              >
                {loadingReplies ? 'Loading...' : showReplies ? 'Hide Replies' : `View ${comment.replyCount} ${comment.replyCount === 1 ? 'reply' : 'replies'}`}
              </button>
            )}
            <span className="text-slate-400">
              {new Date(comment.createdAt).toLocaleDateString()}
            </span>
          </div>

          {isReplying && (
            <div className="mt-3 ml-2">
              <form onSubmit={handlePostReply} className="flex gap-2 relative">
                <input
                  type="text"
                  autoFocus
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  placeholder={`Reply to ${comment.author?.fullName}...`}
                  className="w-full bg-slate-50 border border-slate-200 rounded-full pl-4 pr-12 py-2 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                />
                <button 
                  type="submit"
                  disabled={!replyContent.trim()}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-full disabled:opacity-50 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {showReplies && replies.length > 0 && (
            <div className="mt-2">
              {replies.map(reply => (
                <CommentItem 
                  key={reply._id || reply.id} 
                  comment={reply} 
                  depth={depth + 1} 
                  onDelete={(id) => setReplies(replies.filter(r => r._id !== id))} 
                />
              ))}
            </div>
          )}
        </div>
        
        <ConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={handleDeleteComment}
          title="Delete Comment"
          message="Are you sure you want to delete this comment? This action cannot be undone."
          confirmText="Delete"
        />
      </div>
    );
  };

  return (
    <div className="mt-8">
      <h3 className="text-lg font-bold text-slate-800 mb-4">Comments</h3>
      
      {currentUser && (
        <form onSubmit={handlePostComment} className="flex gap-3 mb-8">
          <img 
            src={currentUser.profileImageUrl || `https://ui-avatars.com/api/?name=${currentUser.fullName}`} 
            alt="Avatar"
            className="w-10 h-10 rounded-full"
          />
          <div className="flex-1 relative">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Write a comment..."
              className="w-full bg-slate-50 border border-slate-200 rounded-full pl-4 pr-12 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
            />
            <button 
              type="submit"
              disabled={!newComment.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-full disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-center text-slate-500 py-4">Loading comments...</div>
      ) : comments.length > 0 ? (
        <div className="space-y-2">
          {comments.map(comment => (
            <CommentItem 
              key={comment._id || comment.id} 
              comment={comment} 
              onDelete={(id) => setComments(comments.filter(c => c._id !== id))} 
            />
          ))}
        </div>
      ) : (
        <div className="text-center text-slate-500 py-8 bg-slate-50 rounded-xl border border-slate-100 border-dashed">
          No comments yet. Be the first to share your thoughts!
        </div>
      )}
    </div>
  );
}
