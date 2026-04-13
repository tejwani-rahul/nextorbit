import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { createPost, uploadImage } from '../../store/slices/forumSlice';
import { Image, Send, X, Loader2, ChevronDown, Smile } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';

export default function CreatePostWidget({ onSuccess, onCancel, lockedCommunityId = null, lockedCommunityName = null }) {
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.user);
  const { communities } = useSelector((state) => state.community);
  const [content, setContent] = useState('');
  const [images, setImages] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [selectedCommunityId, setSelectedCommunityId] = useState(lockedCommunityId || '');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);
  const isSubmittingRef = useRef(false);

  const MAX_CHARS = 2000;
  const charCount = content.length;
  const charsRemaining = MAX_CHARS - charCount;
  const isOverLimit = charCount > MAX_CHARS;
  const isNearLimit = charsRemaining <= 20 && !isOverLimit;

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
    setContent(prevInput => prevInput + emojiObject.emoji);
  };

  // Only show communities the user follows
  const followedCommunities = communities.filter(c => c.isFollowing);

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    
    if (images.length + files.length > 4) {
      alert("You can only upload up to 4 images per post.");
      return;
    }
    
    if (files.length > 0) {
      setImages([...images, ...files]);
      const newUrls = files.map(file => URL.createObjectURL(file));
      setPreviewUrls([...previewUrls, ...newUrls]);
    }
  };

  const removeImage = (indexToRemove) => {
    setImages(images.filter((_, index) => index !== indexToRemove));
    setPreviewUrls(previewUrls.filter((_, index) => index !== indexToRemove));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() && images.length === 0) return;
    if (isOverLimit) return;
    if (isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    setLoading(true);
    setSubmitError('');
    let uploadedImages = [];

    try {
      if (images.length > 0) {
        uploadedImages = await dispatch(uploadImage(images)).unwrap();
      }

      const postData = {
        content,
        images: uploadedImages,
      };

      // Attach communityId if selected
      const communityId = lockedCommunityId || selectedCommunityId;
      if (communityId) {
        postData.communityId = communityId;
      }

      await dispatch(createPost(postData)).unwrap();

      setContent('');
      setImages([]);
      setPreviewUrls([]);
      setSelectedCommunityId(lockedCommunityId || '');
      
      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error('Failed to create post:', error);
      const status = error?.status || error?.response?.status;
      if (status === 302 || status === 404) {
        setSubmitError('Your session is not ready yet. Please wait a moment and try again.');
      } else {
        setSubmitError(error?.message || 'Failed to publish post. Please try again.');
      }
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const selectedCommunity = followedCommunities.find(c => (c.id || c._id) === selectedCommunityId);

  return (
    <div className="bg-white rounded-md shadow-sm border border-slate-300 p-4 mb-4">
      <form onSubmit={handleSubmit}>
        {/* Community Selector */}
        <div className="mb-3 pl-12">
          {lockedCommunityId ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-200 rounded-full text-sm font-semibold text-indigo-700">
              <div className="w-4 h-4 rounded-full bg-indigo-200 flex items-center justify-center text-[10px] font-bold text-indigo-700">
                {lockedCommunityName?.charAt(0).toUpperCase() || 'C'}
              </div>
              n/{lockedCommunityName || 'Community'}
            </div>
          ) : followedCommunities.length > 0 ? (
            <div className="relative inline-block">
              <select
                value={selectedCommunityId}
                onChange={(e) => setSelectedCommunityId(e.target.value)}
                className="appearance-none bg-slate-50 border border-slate-200 rounded-full px-3 py-1.5 pr-8 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                <option value="">Post to your profile</option>
                {followedCommunities.map(c => (
                  <option key={c.id || c._id} value={c.id || c._id}>
                    n/{c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          ) : null}
        </div>

        <div className="flex gap-3">
          <img
            src={currentUser?.profilePhoto || `https://ui-avatars.com/api/?name=${currentUser?.fullName || 'User'}`}
            alt="Profile"
            className="w-9 h-9 rounded-full object-cover border border-slate-200"
          />
          <div className="flex-1">
            <textarea
              placeholder={selectedCommunityId || lockedCommunityId ? `Post to n/${selectedCommunity?.name || lockedCommunityName || 'community'}...` : 'Create a post...'}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-md p-3 min-h-[120px] resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 text-sm"
              autoFocus
            />
            {submitError && (
              <p className="mt-2 text-xs font-medium text-rose-600">{submitError}</p>
            )}
            
            {previewUrls.length > 0 && (
              <div className={`mt-3 grid gap-2 ${previewUrls.length === 1 ? 'grid-cols-1' : previewUrls.length === 2 ? 'grid-cols-2' : 'grid-cols-2'}`}>
                {previewUrls.map((url, index) => (
                  <div key={index} className="relative rounded-md overflow-hidden border border-slate-200 bg-slate-50 aspect-video sm:aspect-auto sm:h-48 group">
                    <img src={url} alt={`Preview ${index}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      className="absolute top-2 right-2 bg-slate-900/60 hover:bg-slate-900 text-white p-1.5 rounded-md backdrop-blur-sm transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 justify-between mt-3 pt-3 border-t border-slate-100 pl-2 sm:pl-12">
          <div className="flex items-center gap-1">
            <input
              type="file"
              id="post-image"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleImageChange}
            />
            <label
              htmlFor="post-image"
              className="flex items-center gap-2 p-2 rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              <Image className="w-5 h-5" />
            </label>
            
            <div className="relative" ref={emojiPickerRef}>
              <button
                type="button"
                className="flex items-center gap-2 p-2 rounded-full text-slate-500 hover:bg-slate-100 transition-colors"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              >
                <Smile className="w-5 h-5" />
              </button>
              
              {showEmojiPicker && (
                <div className="absolute z-50 top-10 left-0 shadow-lg mt-2">
                  <EmojiPicker onEmojiClick={onEmojiClick} />
                </div>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <span className={`text-xs font-semibold ${isOverLimit ? 'text-rose-500' : isNearLimit ? 'text-amber-500' : 'text-slate-400'}`}>
              {isOverLimit ? charsRemaining : `${charCount} / ${MAX_CHARS}`}
            </span>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-1.5 rounded-full font-bold text-sm text-indigo-600 hover:bg-indigo-50 transition-colors"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={loading || isOverLimit || (!content.trim() && images.length === 0)}
              className="flex items-center gap-2 px-6 py-1.5 bg-indigo-600 text-white rounded-full font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-all"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Posting...
                </>
              ) : (
                'Post'
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
