import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { repostPost } from '../../store/slices/forumSlice';
import { X, Repeat2, Loader2 } from 'lucide-react';

export default function RepostModal({ isOpen, onClose, originalPost, currentUser }) {
  const dispatch = useDispatch();
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen || !originalPost) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await dispatch(repostPost({
        postId: originalPost._id || originalPost.id,
        repostCaption: caption
      })).unwrap();
      
      setCaption('');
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
            <div className="flex-1">
              <textarea
                placeholder="Add a thought... (optional)"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                autoFocus
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 min-h-[80px] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-slate-800"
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
