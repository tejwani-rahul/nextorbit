import React, { useState, useRef, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { X, Loader2, Camera, CheckCircle2, XCircle, ImagePlus, Trash2 } from 'lucide-react';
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
  const [bannerPreview, setBannerPreview] = useState(community?.banner?.url || null);
  const [bannerFile, setBannerFile] = useState(null);
  
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  
  const [isCheckingName, setIsCheckingName] = useState(false);
  const [nameAvailable, setNameAvailable] = useState(isEditing ? true : null);
  const checkTimeout = useRef(null);
  const fileInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (checkTimeout.current) clearTimeout(checkTimeout.current);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    setNewName(community?.name || '');
    setNewDesc(community?.description || '');
    setAvatarPreview(community?.avatar?.url || null);
    setAvatarFile(null);
    setBannerPreview(community?.banner?.url || null);
    setBannerFile(null);
    setError('');
    setNameAvailable(isEditing ? true : null);
  }, [isOpen, community, isEditing]);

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

  const handleBannerChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setBannerFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setBannerPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveBanner = () => {
    setBannerPreview(null);
    setBannerFile(null);
    if (bannerInputRef.current) {
      bannerInputRef.current.value = '';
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
      let finalBanner = isEditing ? (community?.banner || { url: '', publicId: '' }) : { url: '', publicId: '' };
      
      // Upload new avatar if selected
      if (avatarFile) {
        const avatarForm = new FormData();
        avatarForm.append('avatar', avatarFile);
        const uploadRes = await api.post('/upload/community-avatar', avatarForm, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        finalAvatar = uploadRes.data.data;
      }

      // Upload new banner if selected
      if (bannerFile) {
        const bannerForm = new FormData();
        bannerForm.append('banner', bannerFile);
        const uploadRes = await api.post('/upload/community-banner', bannerForm, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        finalBanner = uploadRes.data.data;
      } else if (!bannerPreview) {
        finalBanner = { url: '', publicId: '' };
      }

      if (isEditing) {
        const communityId = community.id || community._id;
        const res = await api.put(`/communities/${communityId}`, {
          name: normalizedName,
          description: newDesc.trim(),
          avatar: finalAvatar,
          banner: finalBanner,
        });
        if (onUpdated) onUpdated(res.data?.data?.slug);
      } else {
        await dispatch(createCommunity({
          name: normalizedName,
          description: newDesc.trim(),
          avatar: finalAvatar || avatarPreview,
          banner: finalBanner,
        })).unwrap();
      }

      setNewName('');
      setNewDesc('');
      setAvatarPreview(null);
      setAvatarFile(null);
      setBannerPreview(null);
      setBannerFile(null);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || `Failed to ${isEditing ? 'update' : 'create'} community.`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-[480px] border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex-none flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white/80 backdrop-blur-md z-10">
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">{isEditing ? 'Edit Community' : 'Create Community'}</h2>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto">
          <form id="community-form" onSubmit={handleCreate} className="flex-1">
            {/* Banner & Avatar Section */}
            <div className="relative mb-16 group/banner">
              {/* Banner Area */}
              <div className="relative w-full h-32 sm:h-40 bg-slate-50 overflow-hidden">
                {bannerPreview ? (
                  <img src={bannerPreview} alt="Banner Preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-r from-indigo-100 via-blue-50 to-purple-100" />
                )}
                
                {/* Banner Actions Overlay */}
                <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-all flex items-start justify-end p-3 opacity-0 hover:opacity-100 group-hover/banner:opacity-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bannerInputRef.current?.click()}
                      className="px-3 py-1.5 bg-white/90 hover:bg-white text-slate-700 text-xs font-semibold rounded-lg shadow-sm backdrop-blur transition-colors flex items-center gap-1.5"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {bannerPreview ? 'Change Banner' : 'Add Banner'}
                    </button>
                    {bannerPreview && (
                      <button
                        type="button"
                        onClick={handleRemoveBanner}
                        className="px-3 py-1.5 bg-rose-500/90 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg shadow-sm backdrop-blur transition-colors flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <input type="file" ref={bannerInputRef} className="hidden" accept="image/*" onChange={handleBannerChange} />
              </div>

              {/* Avatar Area */}
              <div className="absolute -bottom-10 left-6">
                <div className="relative group/avatar">
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="w-24 h-24 rounded-full bg-white border-4 border-white shadow-md flex items-center justify-center text-indigo-600 font-bold text-3xl overflow-hidden cursor-pointer hover:bg-indigo-50 transition-colors"
                  >
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <span>{newName?.charAt(0).toUpperCase() || 'C'}</span>
                    )}
                    
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                      <Camera className="w-6 h-6" />
                    </div>
                  </div>
                  {/* Small badge to indicate uploadable */}
                  <div className="absolute bottom-0 right-0 bg-indigo-600 rounded-full p-1.5 border-2 border-white text-white shadow-sm pointer-events-none">
                    <Camera className="w-3.5 h-3.5" />
                  </div>
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageChange} />
                </div>
              </div>
            </div>

            <div className="p-6 pt-0 space-y-6">
              {/* Name Block */}
              <div>
                <label className="flex items-center justify-between text-sm font-semibold text-slate-700 mb-2">
                  <span>Community Name</span>
                  <span className="text-xs font-normal text-slate-400">Required</span>
                </label>
                <div className="relative group">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium select-none group-focus-within:text-indigo-500 transition-colors">n/</span>
                  <input
                    type="text"
                    value={newName}
                    onChange={handleNameChange}
                    className={`w-full pl-8 pr-10 py-2.5 border rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 transition-all shadow-sm ${
                      nameAvailable === false ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500 bg-rose-50/30' : 
                      nameAvailable === true ? 'border-emerald-300 focus:ring-emerald-500/20 focus:border-emerald-500 bg-emerald-50/30' : 
                      'border-slate-200 focus:ring-indigo-500/20 focus:border-indigo-500'
                    }`}
                    placeholder="technology"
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
                  <p className="mt-2 text-xs text-rose-500 font-medium flex items-center gap-1"><XCircle className="w-3.5 h-3.5" /> This name is already taken.</p>
                )}
                {nameAvailable === true && (
                  <p className="mt-2 text-xs text-emerald-600 font-medium flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Name is available!</p>
                )}
              </div>

              {/* Description Block */}
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Description</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all resize-none shadow-sm"
                  placeholder="What's this community about?"
                  rows={3}
                  maxLength={500}
                />
                <div className="flex justify-end mt-1.5">
                  <span className={`text-xs font-semibold ${newDesc.length > 480 ? 'text-amber-500' : 'text-slate-400'}`}>
                    {newDesc.length}/500
                  </span>
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-xs font-medium flex items-start gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          </form>
        </div>

        {/* Footer Actions */}
        <div className="flex-none p-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-slate-600 font-semibold text-sm rounded-xl hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="community-form"
            disabled={creating || !newName.trim() || nameAvailable === false || isCheckingName}
            className="px-5 py-2.5 bg-indigo-600 text-white font-semibold text-sm rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm shadow-indigo-200 flex items-center justify-center gap-2"
          >
            {creating && <Loader2 className="w-4 h-4 animate-spin" />}
            {creating ? (isEditing ? 'Saving...' : 'Creating...') : (isEditing ? 'Save Changes' : 'Create Community')}
          </button>
        </div>
      </div>
    </div>
  );
}
