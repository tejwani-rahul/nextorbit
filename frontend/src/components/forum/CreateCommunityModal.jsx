import React, { useState, useRef, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { X, Loader2, Camera, CheckCircle2, XCircle } from 'lucide-react';
import slugify from 'slugify';
import { createCommunity } from '../../store/slices/communitySlice';
import api from '../../api/axios';

const toCommunitySlug = (value) => slugify(value || '', { lower: true, strict: true, trim: true });

export default function CreateCommunityModal({ isOpen, onClose, community, onUpdated }) {
  const dispatch = useDispatch();
  const isEditing = !!community;
  
  const [newName, setNewName] = useState(community?.name || '');
  const [newDesc, setNewDesc] = useState(community?.description || '');
  const [avatarPreview, setAvatarPreview] = useState(community?.avatar?.url || null);
  const [avatarFile, setAvatarFile] = useState(null);
  
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  
  const [isCheckingName, setIsCheckingName] = useState(false);
  const [nameAvailable, setNameAvailable] = useState(isEditing ? true : null);
  const checkTimeout = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (checkTimeout.current) clearTimeout(checkTimeout.current);
    }
  }, []);

  if (!isOpen) return null;

  const handleNameChange = (e) => {
    const slug = toCommunitySlug(e.target.value);
    setNewName(slug);
    setError('');
    setNameAvailable(null);

    if (checkTimeout.current) clearTimeout(checkTimeout.current);

    if (!slug || slug.length < 3) {
      setIsCheckingName(false);
      return;
    }

    setIsCheckingName(true);
    checkTimeout.current = setTimeout(async () => {
      try {
        if (isEditing && slug === community?.slug) {
          setNameAvailable(true);
          return;
        }
        // If the fetch by slug works, it means it's taken
        await api.get(`/communities/${slug}`);
        setNameAvailable(false);
      } catch (err) {
        // If it 404s, it's not found -> available!
        if (err.response?.status === 404 || err.response?.status === 400) {
          setNameAvailable(true);
        } else {
          setNameAvailable(null);
        }
      } finally {
        setIsCheckingName(false);
      }
    }, 600);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const normalizedName = toCommunitySlug(newName);

    if (!normalizedName || normalizedName.length < 3) {
      setError('Community name must be at least 3 characters.');
      return;
    }
    if (nameAvailable === false) {
      setError('Community name is already taken.');
      return;
    }
    
    setCreating(true);
    setError('');

    try {
      let finalAvatar = isEditing ? community?.avatar : null;
      
      // Upload new avatar if selected
      if (avatarFile) {
        const formData = new FormData();
        formData.append('avatar', avatarFile);
        const uploadRes = await api.post('/upload/community-avatar', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        finalAvatar = uploadRes.data.data;
      }

      if (isEditing) {
        const communityId = community.id || community._id;
        const res = await api.put(`/communities/${communityId}`, {
          name: normalizedName,
          description: newDesc.trim(),
          avatar: finalAvatar
        });
        if (onUpdated) onUpdated(res.data?.data?.slug);
      } else {
        await dispatch(createCommunity({
          name: normalizedName,
          description: newDesc.trim(),
          avatar: finalAvatar || avatarPreview // Provide the finalAvatar or preview payload
        })).unwrap();
      }

      setNewName('');
      setNewDesc('');
      setAvatarPreview(null);
      setAvatarFile(null);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || `Failed to ${isEditing ? 'update' : 'create'} community.`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">{isEditing ? 'Edit Community' : 'Create Community'}</h2>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="p-6 space-y-5">
          {/* Avatar Upload */}
          <div className="flex flex-col items-center gap-3">
             <div 
               onClick={() => fileInputRef.current?.click()}
               className="relative w-24 h-24 rounded-full bg-indigo-50 border-4 border-white shadow-md flex items-center justify-center text-indigo-600 font-bold text-3xl overflow-hidden cursor-pointer group hover:bg-indigo-100 transition-colors"
             >
               {avatarPreview ? (
                 <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
               ) : (
                 <span className="group-hover:hidden">{newName?.charAt(0).toUpperCase() || 'C'}</span>
               )}
               
               {/* Overlay Icon */}
               <div className={`absolute inset-0 bg-black/40 flex items-center justify-center text-white transition-opacity ${avatarPreview ? 'opacity-0 group-hover:opacity-100' : 'hidden group-hover:flex'}`}>
                 <Camera className="w-8 h-8" />
               </div>
             </div>
             <p className="text-xs font-semibold text-slate-500 cursor-pointer hover:text-indigo-600 transition-colors" onClick={() => fileInputRef.current?.click()}>
               {avatarPreview ? 'Change Image' : 'Upload Image'}
             </p>
             <input 
               type="file" 
               ref={fileInputRef} 
               className="hidden" 
               accept="image/*"
               onChange={handleImageChange}
             />
          </div>

          {/* Name */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
              <span>Community Name</span>
              <span className="text-xs font-normal text-slate-400">Required</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium select-none">n/</span>
              <input
                type="text"
                value={newName}
                onChange={handleNameChange}
                className={`w-full pl-8 pr-10 py-2.5 border rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 transition-all ${
                  nameAvailable === false ? 'border-rose-300 focus:ring-rose-500/30 focus:border-rose-400 bg-rose-50/30' : 
                  nameAvailable === true ? 'border-emerald-300 focus:ring-emerald-500/30 focus:border-emerald-400 bg-emerald-50/30' : 
                  'border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400'
                }`}
                placeholder="e.g. technology"
                maxLength={50}
                required
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
                {isCheckingName ? (
                  <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" />
                ) : nameAvailable === true ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : nameAvailable === false ? (
                  <XCircle className="w-4 h-4 text-rose-500" />
                ) : null}
              </div>
            </div>
            {nameAvailable === false && (
              <p className="mt-1.5 text-xs text-rose-500 font-medium">This name is already taken.</p>
            )}
            {nameAvailable === true && (
              <p className="mt-1.5 text-xs text-emerald-600 font-medium">Name is available!</p>
            )}
            <p className="mt-1 text-xs text-slate-500">Names cannot have spaces. (e.g., n/tech-news)</p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Description</label>
            <textarea
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all resize-none"
              placeholder="What's this community about?"
              rows={3}
              maxLength={500}
            />
            <div className="flex justify-end mt-1">
              <span className={`text-xs font-semibold ${newDesc.length > 480 ? 'text-amber-500' : 'text-slate-400'}`}>
                {newDesc.length}/500
              </span>
            </div>
          </div>

          {/* Error */}
          {error && (
            <p className="text-rose-500 text-xs font-medium">{error}</p>
          )}

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-slate-100 text-slate-700 font-bold text-sm rounded-lg hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !newName.trim() || nameAvailable === false || isCheckingName}
              className="flex-1 px-4 py-2.5 bg-indigo-600 text-white font-bold text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              {creating ? (isEditing ? 'Saving...' : 'Creating...') : (isEditing ? 'Save Changes' : 'Create')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
