import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { Send, ChevronDown, ArrowUp, ArrowDown, Smile } from 'lucide-react';
import { incrementCommentCount, updateCommentCount } from '../../store/slices/forumSlice';
import ConfirmationModal from '../ui/ConfirmationModal';
import api from '../../api/axios';
import EmojiPicker from 'emoji-picker-react';

// ─────────────────────────────────────────────
// Safari-safe mention parser (NO lookbehinds)
// ─────────────────────────────────────────────
function renderContent(text, mentionMap = {}) {
  const MENTION_RE = /(^|\s)(@[a-zA-Z0-9_]+)/g;
  const parts = [];
  let lastIdx = 0;
  let match;

  while ((match = MENTION_RE.exec(text)) !== null) {
    const before = text.slice(lastIdx, match.index) + match[1];
    if (before) parts.push(before);

    const mention = match[2];
    const username = mention.slice(1).toLowerCase();
    const clerkId = mentionMap[username];

    if (clerkId) {
      parts.push(
        <Link
          key={match.index}
          to={`/forum/user/${clerkId}`}
          className="text-indigo-600 font-medium hover:underline"
        >
          {mention}
        </Link>
      );
    } else {
      parts.push(
        <span key={match.index} className="font-medium text-indigo-600">
          {mention}
        </span>
      );
    }

    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts.length > 0 ? parts : text;
}

// ─────────────────────────────────────────────
// CommentItem — a single comment card with voting
// ─────────────────────────────────────────────
function CommentItem({ comment, isReply, rootId, currentUser, onReplyClick, onDelete, onVote, mentionMap }) {
  const isAuthor = Boolean(
    currentUser &&
      comment.author &&
      (currentUser._id === comment.author._id ||
        currentUser.id === comment.author._id ||
        currentUser.clerkUserId === comment.author.clerkUserId)
  );

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const commentId = comment._id || comment.id;

  // Determine user's active vote locally
  const currentUserId = currentUser?._id || currentUser?.id;
  const hasUpvoted = comment.upvotes?.some((id) => id === currentUserId || id?._id === currentUserId);
  const hasDownvoted = comment.downvotes?.some((id) => id === currentUserId || id?._id === currentUserId);

  // Local optimistic score zero-floor
  const displayScore = Math.max(0, comment.score || 0);

  return (
    <div
      id={`comment-${commentId}`}
      className={`flex gap-2 sm:gap-3 mb-4 ${isReply ? 'ml-3 sm:ml-8 border-l-2 border-slate-100 pl-2 sm:pl-4 mt-2' : ''}`}
    >
      {/* Avatar */}
      <img
        src={
          comment.author?.profilePhoto ||
          `https://ui-avatars.com/api/?name=${comment.author?.username || comment.author?.fullName || 'U'}`
        }
        alt="Avatar"
        className={`${isReply ? 'w-7 h-7' : 'w-8 h-8'} rounded-full flex-shrink-0`}
      />

      <div className="flex-1">
        {/* Comment bubble */}
        <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
          {/* Username header */}
          <div className="mb-1">
            <Link
              to={`/forum/user/${comment.author?.clerkUserId || commentId}`}
              className="font-semibold text-sm text-slate-900 hover:text-indigo-600 transition-colors"
            >
              {comment.author?.username
                ? `u/${comment.author.username}`
                : comment.author?.fullName || 'Unknown User'}
            </Link>
          </div>

          {/* Content with rich-text mention links */}
          <p className="text-slate-700 text-sm whitespace-pre-wrap">
            {renderContent(comment.content, mentionMap)}
          </p>
        </div>

        {/* Action bar (Inline Vote, Reply, Delete) */}
        <div className="flex items-center flex-wrap gap-2 sm:gap-4 mt-1.5 ml-2 text-xs font-medium text-slate-500">
          
          {/* Voting Group */}
          <div className="flex items-center gap-1.5 border border-slate-200 rounded-full px-2 py-0.5 bg-white">
            <button
              onClick={() => currentUser && onVote(commentId, hasUpvoted ? 'none' : 'up')}
              className={`p-1 hover:bg-slate-100 rounded transition-colors ${
                hasUpvoted ? 'text-indigo-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
            <span className={`font-semibold min-w-[12px] text-center ${hasUpvoted ? 'text-indigo-600' : hasDownvoted ? 'text-rose-600' : 'text-slate-600'}`}>
              {displayScore}
            </span>
            <button
              onClick={() => currentUser && onVote(commentId, hasDownvoted ? 'none' : 'down')}
              className={`p-1 hover:bg-slate-100 rounded transition-colors ${
                hasDownvoted ? 'text-rose-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>

          {currentUser && (
            <button
              onClick={() => onReplyClick(comment.author?.username || comment.author?.fullName, rootId || commentId)}
              className="hover:text-indigo-600 transition-colors font-semibold"
            >
              Reply
            </button>
          )}

          {isAuthor && (
            <button
              onClick={() => setIsDeleteModalOpen(true)}
              className="hover:text-rose-600 transition-colors"
            >
              Delete
            </button>
          )}

          <span className="text-slate-400">
            {new Date(comment.createdAt).toLocaleDateString()}
          </span>
        </div>
      </div>

      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => onDelete(commentId)}
        title="Delete Comment"
        message="Are you sure you want to delete this comment? This action cannot be undone."
        confirmText="Delete"
      />
    </div>
  );
}

// ─────────────────────────────────────────────
// CommentSection — main container
// ─────────────────────────────────────────────
export default function CommentSection({ postId }) {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);
  
  // Track context of reply (user and target root container)
  const [activeReplyUser, setActiveReplyUser] = useState(null);
  const [activeRootId, setActiveRootId] = useState(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef(null);
  const currentUser = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();

  useEffect(() => {
    // Close emoji picker when clicking outside
    function handleClickOutside(event) {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const onEmojiClick = (emojiObject) => {
    setNewComment(prevInput => prevInput + emojiObject.emoji);
  };

  useEffect(() => {
    fetchComments(1, true);
  }, [postId]);

  const mentionMap = useMemo(() => {
    const map = {};
    comments.forEach((c) => {
      if (c.author?.username && c.author?.clerkUserId) {
        map[c.author.username.toLowerCase()] = c.author.clerkUserId;
      }
      if (c.mentions && Array.isArray(c.mentions)) {
        c.mentions.forEach((m) => {
          if (m.username && m.clerkUserId) {
            map[m.username.toLowerCase()] = m.clerkUserId;
          }
        });
      }
    });
    return map;
  }, [comments]);

  const fetchComments = async (pageNum, reset = false) => {
    try {
      if (reset) setLoading(true);
      else setLoadingMore(true);

      const res = await api.get(`/comments/${postId}?page=${pageNum}&limit=20`);
      const { data, hasMore: more } = res.data;

      setComments((prev) => (reset ? data : [...prev, ...data]));
      setHasMore(more);
      setPage(pageNum);
    } catch (error) {
      console.error('Failed to load comments', error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleLoadMore = () => fetchComments(page + 1);

  // ---- Submit a comment ----
  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      const payload = { content: newComment };
      // If we are actively replying to a thread, attach the parentId
      if (activeRootId) {
        payload.parentId = activeRootId;
      }

      const res = await api.post(`/comments/${postId}`, payload);
      setComments((prev) => [...prev, res.data.data]);
      setNewComment('');
      setActiveReplyUser(null);
      setActiveRootId(null);
      dispatch(incrementCommentCount(postId));
    } catch (error) {
      console.error('Failed to post comment', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---- Reply: append @username, track parentId ----
  const handleReplyClick = (username, rootId) => {
    if (!username) return;
    
    // Format name if it has spaces
    const cleanName = username.replace(/\s+/g, '');
    const tag = `@${cleanName} `;
    
    setActiveReplyUser(cleanName);
    setActiveRootId(rootId);
    
    setNewComment((prev) => {
      if (prev.includes(tag)) return prev;
      return prev + tag;
    });
    
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  // ---- Optimistic Universal Voting ----
  const handleVote = async (commentId, type) => {
    if (!currentUser) return;
    const userId = currentUser._id || currentUser.id;

    // Optimistic UI update
    setComments((prev) =>
      prev.map((c) => {
        if ((c._id || c.id) !== commentId) return c;

        let upvotes = c.upvotes ? [...c.upvotes] : [];
        let downvotes = c.downvotes ? [...c.downvotes] : [];

        // Remove user from both arrays first
        upvotes = upvotes.filter((id) => id !== userId && id?._id !== userId);
        downvotes = downvotes.filter((id) => id !== userId && id?._id !== userId);

        if (type === 'up') upvotes.push(userId);
        if (type === 'down') downvotes.push(userId);

        return {
          ...c,
          upvotes,
          downvotes,
          score: upvotes.length - downvotes.length,
        };
      })
    );

    try {
      await api.post(`/comments/${commentId}/vote`, { type });
    } catch (error) {
      console.error('Failed to vote', error);
      // Revert optimism by refetching on failure
      fetchComments(1, true);
    }
  };

  // ---- Delete ----
  const handleDelete = async (commentId) => {
    try {
      await api.delete(`/comments/${commentId}`);

      const commentsToRemove = comments.filter((c) => {
        const cId = c._id || c.id;
        const parentId = typeof c.parentId === 'object' && c.parentId !== null
          ? c.parentId._id || c.parentId.id
          : c.parentId;
        return cId === commentId || parentId === commentId;
      }).length;

      // Remove the comment AND any children if it was a root comment
      setComments((prev) => prev.filter((c) => {
        const cId = c._id || c.id;
        const parentId = typeof c.parentId === 'object' && c.parentId !== null
          ? c.parentId._id || c.parentId.id
          : c.parentId;
        return cId !== commentId && parentId !== commentId;
      }));
      dispatch(updateCommentCount({ postId, delta: -Math.max(1, commentsToRemove) }));
    } catch (error) {
      console.error('Failed to delete comment', error);
    }
  };

  // ---- Frontend Grpuping (Faux Nesting) ----
  const rootComments = comments.filter((c) => !c.parentId);
  const getReplies = (parentId) => comments.filter((c) => c.parentId === parentId);

  return (
    <div className="mt-8">
      <h3 className="text-lg font-bold text-slate-800 mb-4">Comments</h3>

      {/* Main Comment Input at the TOP */}
      {currentUser && (
        <form onSubmit={handlePostComment} className="flex gap-3 mb-8 relative" ref={emojiPickerRef}>
          <img
            src={
              currentUser.profileImageUrl ||
              `https://ui-avatars.com/api/?name=${currentUser.username || currentUser.fullName}`
            }
            alt="Avatar"
            className="w-10 h-10 rounded-full flex-shrink-0"
          />
          <div className="flex-1 relative">
            <input
              ref={inputRef}
              type="text"
              value={newComment}
              onChange={(e) => {
                setNewComment(e.target.value);
                // Clear reply target if they delete the @tag
                if (activeReplyUser && !e.target.value.includes(`@${activeReplyUser}`)) {
                  setActiveRootId(null);
                  setActiveReplyUser(null);
                }
              }}
              placeholder={
                activeReplyUser
                  ? `Replying to @${activeReplyUser}...`
                  : 'Write a comment...'
              }
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-4 pr-20 py-3 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
            />
            
            <button
              type="button"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className="absolute right-10 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
              title="Add emoji"
            >
              <Smile className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={!newComment.trim() || isSubmitting}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-indigo-600 hover:bg-indigo-50 rounded-md disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
            >
              {isSubmitting ? (
                <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
            
            {showEmojiPicker && (
              <div className="absolute z-50 right-0 top-12 mt-2 w-full max-w-[320px] shadow-xl">
                <EmojiPicker onEmojiClick={onEmojiClick} width="100%" />
              </div>
            )}
          </div>
        </form>
      )}

      {/* Grouped Faux-Nested Comment List */}
      {loading ? (
        <div className="text-center text-slate-500 py-4">Loading comments...</div>
      ) : comments.length > 0 ? (
        <div className="space-y-4">
          {rootComments.map((rootComment) => {
            const rootId = rootComment._id || rootComment.id;
            const replies = getReplies(rootId);

            return (
              <div key={rootId} className="mb-6">
                {/* 1. Render the Root Comment */}
                <CommentItem
                  comment={rootComment}
                  isReply={false}
                  rootId={null}
                  currentUser={currentUser}
                  onReplyClick={handleReplyClick}
                  onDelete={handleDelete}
                  onVote={handleVote}
                  mentionMap={mentionMap}
                />
                
                {/* 2. Render its Replies directly beneath with indentation styling */}
                {replies.length > 0 && (
                  <div className="mt-2">
                    {replies.map((reply) => (
                      <CommentItem
                        key={reply._id || reply.id}
                        comment={reply}
                        isReply={true}
                        rootId={rootId}
                        currentUser={currentUser}
                        onReplyClick={handleReplyClick}
                        onDelete={handleDelete}
                        onVote={handleVote}
                        mentionMap={mentionMap}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {hasMore && (
            <div className="text-center py-6 border-t border-slate-100">
              <button
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition-colors disabled:opacity-50"
              >
                <ChevronDown className="w-4 h-4" />
                {loadingMore ? 'Loading...' : 'Load More Comments'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center text-slate-500 py-12 bg-slate-50 rounded-xl border border-slate-100 border-dashed">
          No comments yet. Be the first to share your thoughts!
        </div>
      )}
    </div>
  );
}
