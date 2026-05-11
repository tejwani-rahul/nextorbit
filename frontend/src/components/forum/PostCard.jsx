import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquare, Share, Repeat2, MoreHorizontal, Trash2, TrendingUp, ArrowBigUp, ArrowBigDown, Copy, Check, Twitter, Linkedin } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { likePost, deletePost } from '../../store/slices/forumSlice';
import RepostModal from './RepostModal';
import ConfirmationModal from '../ui/ConfirmationModal';
import ImageLightbox from '../ui/ImageLightbox';

const getComparableId = (value) => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return value._id || value.id || value.toString();
  return String(value);
};

const hasUserVote = (votes = [], userId) => {
  if (!userId) return false;
  return votes.some((entry) => getComparableId(entry) === userId);
};

export default function PostCard({ post, isRepostVariant = false, communityCreatorId = null, onVoteUpdate }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector((state) => state.auth.user);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [lightboxState, setLightboxState] = useState({ isOpen: false, images: [], index: 0 });
  const [voteState, setVoteState] = useState({
    upvotes: post?.upvotes || post?.likes || [],
    downvotes: post?.downvotes || [],
  });
  const dropdownRef = useRef(null);
  const shareMenuRef = useRef(null);

  useEffect(() => {
    setVoteState({
      upvotes: post?.upvotes || post?.likes || [],
      downvotes: post?.downvotes || [],
    });
  }, [post?._id, post?.id, post?.upvotes, post?.likes, post?.downvotes]);

  const openLightbox = (e, imgs, idx) => {
    e.stopPropagation();
    setLightboxState({ isOpen: true, images: imgs, index: idx });
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target)) {
        setShareMenuOpen(false);
      }
    };
    if (showDropdown || shareMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDropdown, shareMenuOpen]);

  if (!post) return null;

  const currentUserId = getComparableId(currentUser?._id || currentUser?.id);
  const upvotesData = voteState.upvotes || [];
  const downvotesData = voteState.downvotes || [];
  
  const isUpvoted = hasUserVote(upvotesData, currentUserId);
  const isDownvoted = hasUserVote(downvotesData, currentUserId);
  
  // Ensure vote count is never below 0 visually
  const voteScore = Math.max(0, (upvotesData.length || 0) - (downvotesData.length || 0));

  const hasNativeContent = !!post.content || !!(post.image && post.image.url) || !!(post.images && post.images.length > 0);
  const isRepost = !!post.repostOriginal || !!post.repostCaption || !hasNativeContent;
  
  const displayImages = post.images?.length > 0 ? post.images : (post.image?.url ? [post.image] : []);
  
  const isAuthor = Boolean(
    currentUser && post.author && (
      currentUser._id === post.author._id ||
      currentUser.id === post.author._id ||
      currentUser.id === post.author.id ||
      currentUser.clerkUserId === post.author.clerkUserId ||
      currentUser.id === post.author.clerkUserId
    )
  );

  const isCommunityAdmin = Boolean(
    communityCreatorId && currentUser && (
      currentUser.clerkUserId === communityCreatorId ||
      currentUser.id === communityCreatorId
    )
  );

  const canDelete = isAuthor || isCommunityAdmin;

  const handleUpvote = async (e) => {
    e.stopPropagation();
    if (!currentUser || !currentUserId) {
      navigate('/sign-in');
      return;
    }

    const prevVoteState = { upvotes: [...upvotesData], downvotes: [...downvotesData] };
    const nextUpvotes = upvotesData.filter((entry) => getComparableId(entry) !== currentUserId);
    const nextDownvotes = downvotesData.filter((entry) => getComparableId(entry) !== currentUserId);

    if (!isUpvoted) {
      nextUpvotes.push(currentUserId);
    }

    setVoteState({ upvotes: nextUpvotes, downvotes: nextDownvotes });

    try {
      const result = await dispatch(likePost({ id: post._id || post.id, action: 'upvote' })).unwrap();
      const updatedVotes = {
        upvotes: result?.data?.upvotes || [],
        downvotes: result?.data?.downvotes || [],
      };
      setVoteState(updatedVotes);
      if (onVoteUpdate) {
        onVoteUpdate(post._id || post.id, updatedVotes);
      }
    } catch (error) {
      setVoteState(prevVoteState);
    }
  };

  const handleDownvote = async (e) => {
    e.stopPropagation();
    if (!currentUser || !currentUserId) {
      navigate('/sign-in');
      return;
    }
    // Optimistic check to prevent sending request if it would definitely push below 0 and it isn't an undo
    const currentScore = (upvotesData.length || 0) - (downvotesData.length || 0);
    if (!isDownvoted && currentScore <= 0) {
      return; // Do not allow action if it would drop score to negative
    }

    const prevVoteState = { upvotes: [...upvotesData], downvotes: [...downvotesData] };
    const nextUpvotes = upvotesData.filter((entry) => getComparableId(entry) !== currentUserId);
    const nextDownvotes = downvotesData.filter((entry) => getComparableId(entry) !== currentUserId);

    if (!isDownvoted) {
      nextDownvotes.push(currentUserId);
    }

    setVoteState({ upvotes: nextUpvotes, downvotes: nextDownvotes });

    try {
      const result = await dispatch(likePost({ id: post._id || post.id, action: 'downvote' })).unwrap();
      const updatedVotes = {
        upvotes: result?.data?.upvotes || [],
        downvotes: result?.data?.downvotes || [],
      };
      setVoteState(updatedVotes);
      if (onVoteUpdate) {
        onVoteUpdate(post._id || post.id, updatedVotes);
      }
    } catch (error) {
      setVoteState(prevVoteState);
    }
  };

  const handleRepostClick = (e) => {
    e.stopPropagation();
    if (!currentUser) {
      navigate('/sign-in');
      return;
    }
    setIsModalOpen(true);
  };

    const handleOriginalClick = (e, originalPostId) => {
      e.stopPropagation();
      navigate(`/forum/post/${originalPostId}`);
    };

    const handleCardClick = () => {
      if (!isRepostVariant) {
        navigate(`/forum/post/${post._id || post.id}`);
      }
    };

    const handleDeletePost = (e) => {
      e?.stopPropagation();
      dispatch(deletePost(post._id || post.id));
      if (window.location.pathname.includes('/post/')) {
        navigate('/forum');
      }
    };

    const sharePostId = post._id || post.id || post.repostOriginal?._id || post.repostOriginal?.id;
    const getShareUrl = () => `${window.location.origin}/forum/post/${sharePostId}`;

    const handleCopyShareLink = async (e) => {
      e.stopPropagation();
      if (!sharePostId) return;
      const url = getShareUrl();
      try {
        await navigator.clipboard.writeText(url);
      } catch (err) {
        const textArea = document.createElement('textarea');
        textArea.value = url;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
      setShareMenuOpen(false);
    };

    const handleShareTwitter = (e) => {
      e.stopPropagation();
      if (!sharePostId) return;
      const url = getShareUrl();
      const text = `Check out this post on NextOrbit!`;
      window.open(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
        '_blank'
      );
      setShareMenuOpen(false);
    };

    const handleShareLinkedIn = (e) => {
      e.stopPropagation();
      if (!sharePostId) return;
      const url = getShareUrl();
      window.open(
        `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
        '_blank'
      );
      setShareMenuOpen(false);
    };

    const formatDate = (dateString) => {
      const options = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
      return new Date(dateString).toLocaleDateString(undefined, options);
    };

    // If this card is a nested repost original
    if (isRepostVariant) {
      return (
        <div className="border border-slate-200 rounded-md p-3 bg-white mt-2 hover:border-slate-300 transition-colors cursor-pointer shadow-sm" onClick={() => navigate(`/forum/post/${post._id || post.id}`)}>
          <div className="flex items-center gap-1.5 mb-2 text-xs text-slate-500">
            <img
              src={post.author?.profilePhoto || `https://ui-avatars.com/api/?name=${post.author?.fullName}`}
              alt={post.author?.fullName}
              className="w-5 h-5 rounded-full"
            />
            <span className="font-semibold text-slate-700 hover:underline">{post.author?.fullName}</span>
            <span>•</span>
            <span>{formatDate(post.createdAt)}</span>
          </div>
          <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap">{post.content}</p>
          {displayImages.length > 0 && (
            <div className={`mt-2 grid gap-1 bg-slate-100 border border-slate-200 rounded-md overflow-hidden max-h-48 relative ${
              displayImages.length === 1 ? 'grid-cols-1' : 
              displayImages.length === 2 ? 'grid-cols-2 aspect-video' : 
              displayImages.length === 3 ? 'grid-cols-2 aspect-video' : 
              'grid-cols-2 aspect-video'
            }`}>
              {displayImages.map((img, idx) => (
                <div 
                  key={idx}
                  className={`w-full h-full relative cursor-pointer group overflow-hidden ${
                    displayImages.length === 1 ? 'max-h-[400px]' : 
                    displayImages.length === 3 && idx === 0 ? 'row-span-2' : ''
                  }`}
                  onClick={(e) => openLightbox(e, displayImages, idx)}
                >
                  <img 
                    src={img.url} 
                    alt={`Post content ${idx + 1}`} 
                    className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${displayImages.length === 1 ? 'object-contain' : ''}`} 
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <>
        <div
          className="bg-white rounded-md border border-slate-200 hover:border-slate-400 transition-[border-color,box-shadow,transform] duration-200 cursor-pointer group/card flex w-full h-full hover:shadow-md"
          onClick={handleCardClick}
        >
          {/* Reddit-style side voting bar */}
          <div className="hidden sm:flex flex-col items-center w-12 py-3 bg-slate-50 border-r border-slate-100 rounded-l-md shrink-0">
             <button
                onClick={handleUpvote}
                className={`p-1 rounded hover:bg-slate-200 transition-colors z-10 ${isUpvoted ? 'text-orange-600' : 'text-slate-400 hover:text-orange-500'}`}
              >
                <ArrowBigUp className={`w-6 h-6 ${isUpvoted ? 'fill-current' : ''}`} />
              </button>
              <span className={`text-xs font-bold my-0.5 ${isUpvoted ? 'text-orange-600' : isDownvoted ? 'text-indigo-600' : 'text-slate-800'}`}>
                {voteScore}
              </span>
              <button
                onClick={handleDownvote}
                className={`p-1 rounded hover:bg-slate-200 transition-colors z-10 ${isDownvoted ? 'text-indigo-600' : 'text-slate-400 hover:text-indigo-500'} ${voteScore <= 0 && !isDownvoted ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <ArrowBigDown className={`w-6 h-6 ${isDownvoted ? 'fill-current' : ''}`} />
              </button>
          </div>

          <div className="flex-1 p-2 sm:p-3 overflow-visible flex flex-col">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 z-10 flex-wrap">
                {/* Community context */}
                {post.communityId && (
                  <>
                    <Link
                      to={`/forum/community/${post.communityId.slug || post.communityId.id || post.communityId._id || post.communityId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 hover:underline"
                    >
                      <div className="w-5 h-5 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-[10px] font-bold flex-shrink-0">
                        {post.communityId.avatar?.url ? (
                          <img src={post.communityId.avatar.url} alt="" className="w-5 h-5 rounded-full object-cover" />
                        ) : (
                          post.communityId.name?.charAt(0).toUpperCase() || 'C'
                        )}
                      </div>
                      <span className="font-bold text-slate-800">n/{post.communityId.name || 'community'}</span>
                    </Link>
                    <span className="text-slate-300">•</span>
                  </>
                )}
                <Link
                  to={`/forum/user/${post.author?.clerkUserId}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-1.5 hover:underline"
                >
                  <img
                    src={post.author?.profilePhoto || `https://ui-avatars.com/api/?name=${post.author?.fullName}`}
                    alt="Avatar"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                  {!post.communityId ? (
                    <span className="font-semibold text-slate-800">
                      u/{post.author?.username || post.author?.fullName?.replace(/\s+/g, '') || 'user'}
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Posted by u/{post.author?.username || post.author?.fullName?.replace(/\s+/g, '').toLowerCase() || 'user'}
                    </span>
                  )}
                </Link>
                <span className="text-slate-400">{formatDate(post.createdAt)}</span>
                {isRepost && <span className="ml-1 text-slate-500 flex items-center gap-1 bg-slate-100 px-1.5 rounded"><Repeat2 className="w-3 h-3"/> Reposted</span>}
              </div>
              
              <div className="relative" ref={dropdownRef}>
              <button 
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors z-10" 
                onClick={(e) => { e.stopPropagation(); setShowDropdown(!showDropdown); }}
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {showDropdown && (
                <div 
                  className="absolute right-0 mt-1 w-36 bg-white border border-slate-200 rounded-xl shadow-lg z-20 py-1 overflow-hidden" 
                  onClick={(e) => e.stopPropagation()}
                >
                  {canDelete ? (
                    <button 
                      onClick={(e) => { e.stopPropagation(); setShowDropdown(false); setIsDeleteModalOpen(true); }}
                      className="w-full px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors font-medium"
                    >
                      <Trash2 className="w-4 h-4" />
                      {isAuthor ? 'Delete Post' : 'Remove (Admin)'}
                    </button>
                  ) : (
                    <button 
                      onClick={() => setShowDropdown(false)}
                      className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                    >
                      Report Post
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

            <div className="mb-2">
              {post.repostCaption && <h3 className="text-lg font-semibold text-slate-900 mb-1">{post.repostCaption}</h3>}
              {post.content && <h3 className={`text-base font-semibold text-slate-900 mb-2 ${post.repostCaption ? 'text-sm font-normal text-slate-700' : ''}`}>{post.content}</h3>}
              
              {displayImages.length > 0 && !isRepost && (
                <div className={`mt-2 mb-2 bg-slate-50 border border-slate-200 rounded-md overflow-hidden flex justify-center ${
                  displayImages.length === 1 ? 'max-h-[500px]' : 
                  displayImages.length === 2 ? 'grid grid-cols-2 gap-1 max-h-[500px]' : 
                  displayImages.length === 3 ? 'grid grid-cols-2 gap-1 max-h-[500px]' : 
                  'grid grid-cols-2 gap-1 max-h-[500px]'
                }`}>
                  {displayImages.map((img, idx) => (
                    <div
                      key={idx}
                      className={`w-full h-full relative cursor-pointer group overflow-hidden bg-black/5 ${
                        displayImages.length === 1 ? 'w-full' : 
                        displayImages.length === 3 && idx === 0 ? 'row-span-2 h-full' : 'h-full'
                      }`}
                      onClick={(e) => openLightbox(e, displayImages, idx)}
                    >
                      <img 
                        src={img.url} 
                        alt={`Post content ${idx + 1}`} 
                        className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${displayImages.length === 1 ? 'object-contain h-full w-full' : ''}`} 
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                    </div>
                  ))}
                </div>
              )}

              {/* Nested Original Post Placeholder */}
              {isRepost && !post.repostOriginal && (
                <div className="border border-slate-200 rounded-md p-4 bg-slate-50 mt-2 flex items-center justify-center cursor-not-allowed">
                  <span className="text-slate-500 text-sm font-medium italic">[Original Post Deleted]</span>
                </div>
              )}

              {/* Nested Original Post */}
              {isRepost && post.repostOriginal && (
                <div
                  className="border border-slate-300 rounded-md p-3 bg-white mt-2 hover:border-slate-400 transition-colors cursor-pointer"
                  onClick={(e) => handleOriginalClick(e, post.repostOriginal._id || post.repostOriginal.id)}
                >
                <div className="flex items-center gap-1.5 mb-2 text-xs text-slate-500">
                    {/* Community context on repost original */}
                    {post.repostOriginal.communityId && (
                      <>
                        <Link
                          to={`/forum/community/${post.repostOriginal.communityId.slug || post.repostOriginal.communityId.id || post.repostOriginal.communityId._id || post.repostOriginal.communityId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 hover:underline"
                        >
                          <div className="w-4 h-4 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-[8px] font-bold flex-shrink-0">
                            {post.repostOriginal.communityId.name?.charAt(0).toUpperCase() || 'C'}
                          </div>
                          <span className="font-bold text-slate-700">n/{post.repostOriginal.communityId.name || 'community'}</span>
                        </Link>
                        <span className="text-slate-300">•</span>
                      </>
                    )}
                    <img
                      src={post.repostOriginal.author?.profilePhoto || `https://ui-avatars.com/api/?name=${post.repostOriginal.author?.fullName}`}
                      alt={post.repostOriginal.author?.fullName}
                      className="w-5 h-5 rounded-full"
                    />
                    <span className="font-semibold text-slate-800 hover:underline">
                      u/{post.repostOriginal.author?.username || post.repostOriginal.author?.fullName?.replace(/\s+/g, '') || 'user'}
                    </span>
                    <span>• {formatDate(post.repostOriginal.createdAt)}</span>
                  </div>

                  <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap">{post.repostOriginal.content}</p>

                  {(() => {
                    const originalImages = post.repostOriginal.images?.length > 0 ? post.repostOriginal.images : (post.repostOriginal.image?.url ? [post.repostOriginal.image] : []);
                    if (originalImages.length > 0) {
                      return (
                        <div className={`mt-2 bg-slate-50 border border-slate-200 rounded-md overflow-hidden max-h-[400px] flex justify-center ${
                          originalImages.length === 1 ? '' : 
                          originalImages.length === 2 ? 'grid grid-cols-2 aspect-video' : 
                          originalImages.length === 3 ? 'grid grid-cols-2 aspect-video' : 
                          'grid grid-cols-2 aspect-video'
                        }`}>
                          {originalImages.map((img, idx) => (
                            <div 
                              key={idx}
                              className={`w-full h-full relative cursor-pointer ${
                                originalImages.length === 1 ? 'w-auto max-h-[400px]' : 
                                originalImages.length === 3 && idx === 0 ? 'row-span-2' : ''
                              }`}
                              onClick={(e) => openLightbox(e, originalImages, idx)}
                            >
                              <img 
                                src={img.url} 
                                alt={`Original content ${idx + 1}`} 
                                className={`w-full h-full object-cover ${originalImages.length === 1 ? 'object-contain' : ''}`} 
                              />
                            </div>
                          ))}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 mt-1 text-xs font-bold text-slate-500">
              {/* Mobile Voting */}
              <div className="flex sm:hidden items-center bg-slate-100 rounded-full mr-2">
                <button
                  onClick={handleUpvote}
                  className={`p-1.5 rounded-l-full hover:bg-slate-200 transition-colors z-10 ${isUpvoted ? 'text-orange-600' : ''}`}
                >
                  <ArrowBigUp className={`w-5 h-5 ${isUpvoted ? 'fill-current' : ''}`} />
                </button>
                <span className={`px-1.5 ${isUpvoted ? 'text-orange-600' : isDownvoted ? 'text-indigo-600' : ''}`}>{voteScore}</span>
                <button
                  onClick={handleDownvote}
                  className={`p-1.5 rounded-r-full hover:bg-slate-200 transition-colors z-10 ${isDownvoted ? 'text-indigo-600' : ''} ${voteScore <= 0 && !isDownvoted ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <ArrowBigDown className={`w-5 h-5 ${isDownvoted ? 'fill-current' : ''}`} />
                </button>
              </div>

              <button className="flex items-center gap-1.5 px-2 py-1.5 hover:bg-slate-100 rounded transition-colors z-10">
                <MessageSquare className="w-4 h-4" />
                <span>{post.commentCount || 0} Comments</span>
              </button>

              <button
                onClick={handleRepostClick}
                className="flex items-center gap-1.5 px-2 py-1.5 hover:bg-slate-100 rounded transition-colors z-10"
              >
                <Repeat2 className="w-4 h-4" />
                <span>Repost</span>
              </button>

              <div className="relative" ref={shareMenuRef}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShareMenuOpen((prev) => !prev);
                  }}
                  className="flex items-center gap-1.5 px-2 py-1.5 hover:bg-slate-100 rounded transition-colors z-10"
                  disabled={!sharePostId}
                >
                  <Share className="w-4 h-4" />
                  <span>Share</span>
                </button>
                {shareMenuOpen && (
                  <div
                    className="absolute right-0 top-full mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-100 py-2 z-50 overflow-hidden"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={handleCopyShareLink}
                      className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
                    >
                      {shareCopied ? (
                        <>
                          <Check className="w-[18px] h-[18px] text-green-600" />
                          <span className="text-green-700 font-medium">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-[18px] h-[18px] text-gray-500" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                    <div className="h-[1px] bg-slate-100 my-0"></div>
                    <button
                      onClick={handleShareTwitter}
                      className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
                    >
                      <Twitter className="w-[18px] h-[18px] text-gray-500" />
                      <span>Share on Twitter</span>
                    </button>
                    <button
                      onClick={handleShareLinkedIn}
                      className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
                    >
                      <Linkedin className="w-[18px] h-[18px] text-gray-500" />
                      <span>Share on LinkedIn</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        <RepostModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          originalPost={isRepost ? post.repostOriginal : post}
          currentUser={currentUser}
        />
        <ConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={handleDeletePost}
          title="Delete Post"
          message="Are you sure you want to delete this post? This action cannot be undone."
          confirmText="Delete"
        />
        <ImageLightbox
          isOpen={lightboxState.isOpen}
          onClose={() => setLightboxState({ ...lightboxState, isOpen: false })}
          images={lightboxState.images}
          initialIndex={lightboxState.index}
        />
      </>
    );
  }
