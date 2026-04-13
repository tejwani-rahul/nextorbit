import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import api from '../../api/axios';
import { repostPost } from '../../store/slices/forumSlice';
import { fetchCommunities } from '../../store/slices/communitySlice';
import { X, Repeat2, Loader2, Users } from 'lucide-react';

export default function RepostModal({ isOpen, onClose, originalPost, currentUser }) {
  const dispatch = useDispatch();
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(false);
  const [targetType, setTargetType] = useState('profile');
  const [selectedCommunity, setSelectedCommunity] = useState('');
  
  const { communities, loading: fetchingComms } = useSelector((state) => state.community);
  const followedCommunities = communities.filter(c => c.isFollowing);

  useEffect(() => {
    if (isOpen) {
      if (communities.length === 0) {
        dispatch(fetchCommunities({ limit: 50 }));
      }
      if (followedCommunities.length > 0 && !selectedCommunity) {
        setSelectedCommunity(followedCommunities[0]._id || followedCommunities[0].id);
      }
    }
  }, [isOpen, communities.length, followedCommunities, selectedCommunity, dispatch]);

  if (!isOpen || !originalPost) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const payload = {
        postId: originalPost._id || originalPost.id,
        repostCaption: caption
      };
      
      if (targetType === 'community' && selectedCommunity) {
        payload.communityId = selectedCommunity;
      }

      await dispatch(repostPost(payload)).unwrap();
      
      setCaption('');
      setTargetType('profile');
      onClose();
    } catch (error) {
      console.error('Failed to repost:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div 
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <Repeat2 className="w-5 h-5 text-indigo-500" />
            Repost
          </h3>
          <button 
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4">
          <div className="flex gap-3 mb-4">
            <img 
              src={currentUser?.profileImageUrl || `https://ui-avatars.com/api/?name=${currentUser?.fullName}`} 
              alt="You"
              className="w-10 h-10 rounded-full border border-slate-100"
            />
            <div className="flex-1 flex flex-col gap-2">
              <div className="flex bg-slate-100 p-1 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setTargetType('profile')}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors ${targetType === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  My Profile
                </button>
                <button
                  type="button"
                  onClick={() => setTargetType('community')}
                  className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors ${targetType === 'community' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Community
                </button>
              </div>

              {targetType === 'community' && (
                <div className="mt-1 animate-in fade-in slide-in-from-top-1 duration-200">
                  {fetchingComms && followedCommunities.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500 px-1 py-2">
                      <Loader2 className="w-3 h-3 animate-spin" /> Loading communities...
                    </div>
                  ) : followedCommunities.length > 0 ? (
                    <select
                      value={selectedCommunity}
                      onChange={(e) => setSelectedCommunity(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-sm text-slate-700 rounded-lg px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {followedCommunities.map(c => (
                        <option key={c._id || c.id} value={c._id || c.id}>{c.name}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-lg border border-amber-100">
                      You haven't joined any communities to post to.
                    </div>
                  )}
                </div>
              )}

              <textarea
                placeholder="Add a thought... (optional)"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                autoFocus
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 mt-1 min-h-[80px] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-800"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-3 bg-white mt-2">
            <div className="flex items-center gap-2 mb-2">
              <img 
                src={originalPost.author?.profilePhoto || `https://ui-avatars.com/api/?name=${originalPost.author?.fullName}`} 
                alt="Author"
                className="w-5 h-5 rounded-full"
              />
              <span className="text-xs font-semibold text-slate-800">{originalPost.author?.fullName}</span>
            </div>
            <p className="text-sm text-slate-600 line-clamp-3 whitespace-pre-wrap">{originalPost.content}</p>
            {originalPost.image?.url && (
              <div className="mt-2 h-24 overflow-hidden rounded-md border border-slate-100 bg-slate-50 relative">
                <img src={originalPost.image.url} alt="Preview" className="w-full h-full object-cover opacity-80" />
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="flex items-center gap-2 px-5 py-2 font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors shadow-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Repost'}
          </button>
        </div>
      </div>
    </div>
  );
}
