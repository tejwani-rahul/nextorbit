import React, { useState, useEffect, useRef } from 'react';
import { Search, Loader2, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../../api/axios';
import NotificationDropdown from './NotificationDropdown';

export function ForumMobileSearchBar() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  
  const dropdownRef = useRef(null);
  const debounceRef = useRef(null);

  // Debounced preview search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setPreview(null);
      setShowDropdown(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get(`/search/top?q=${encodeURIComponent(query.trim())}`);
        setPreview(res.data.data);
        setShowDropdown(true);
      } catch (err) {
        console.error('Search preview failed:', err);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      setShowDropdown(false);
      navigate(`/forum/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const hasResults = preview && (preview.posts?.length > 0 || preview.users?.length > 0 || preview.communities?.length > 0);

  return (
    <div ref={dropdownRef} className="w-full max-w-[280px] sm:max-w-sm mx-auto relative group z-50">
      <form onSubmit={handleSearch} className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
        </div>
        <input
          type="text"
          placeholder="Search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { if (preview) setShowDropdown(true); }}
          className="w-full bg-slate-100/80 border border-slate-200 rounded-full py-1.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all text-slate-800 placeholder:text-slate-500 shadow-inner"
        />
      </form>

      {/* Search Preview Dropdown */}
      {showDropdown && (
        <div className="absolute top-[calc(100%+12px)] -left-[60px] sm:-left-4 right-[-60px] sm:-right-4 mt-1 bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 max-h-[70vh] overflow-y-auto z-[999] transform origin-top animate-in fade-in slide-in-from-top-2 duration-200">
          {searching ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            </div>
          ) : hasResults ? (
            <div className="p-3">
              {preview.users?.length > 0 && (
                <div className="mb-4">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 py-1 mb-1">Users</p>
                  <div className="flex flex-col gap-0.5">
                    {preview.users.map(user => (
                      <Link
                        key={user.id || user._id}
                        to={`/forum/user/${user.clerkUserId}`}
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all text-left"
                      >
                        <img
                          src={user.profilePhoto || `https://ui-avatars.com/api/?name=${user.fullName}&background=6366f1&color=fff&size=40`}
                          className="w-9 h-9 rounded-full object-cover ring-2 ring-transparent transition-all flex-shrink-0"
                          alt=""
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800 truncate">{user.fullName}</p>
                          {user.username && <p className="text-[13px] text-slate-500 truncate">u/{user.username}</p>}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {preview.communities?.length > 0 && (
                <div className="mb-4">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 py-1 mb-1">Communities</p>
                  <div className="flex flex-col gap-0.5">
                    {preview.communities.map(c => (
                      <Link
                        key={c.id || c._id}
                        to={`/forum/community/${c.slug || c.id || c._id}`}
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all text-left"
                      >
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center text-indigo-600 text-sm font-bold flex-shrink-0">
                          {c.name?.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800 truncate">n/{c.name}</p>
                          <p className="text-[13px] text-slate-500 truncate">{c.memberCount || 0} members</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {preview.posts?.length > 0 && (
                <div className="mb-2">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 py-1 mb-1">Posts</p>
                  <div className="flex flex-col gap-0.5">
                    {preview.posts.map(post => (
                      <Link
                        key={post.id || post._id}
                        to={`/forum/post/${post.id || post._id}`}
                        onClick={() => setShowDropdown(false)}
                        className="block px-3 py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all text-left"
                      >
                        <p className="text-sm font-medium text-slate-700 line-clamp-2 leading-snug">{post.content || 'Untitled post'}</p>
                        <p className="text-[12px] text-slate-400 mt-1.5 flex items-center gap-1">
                          <span>By</span>
                          <span className="font-medium text-slate-500 truncate">{post.author?.fullName || 'Unknown'}</span>
                        </p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              <div className="border-t border-slate-100 pt-2 mt-2">
                <button
                  onClick={handleSearch}
                  className="w-full flex items-center justify-center gap-2 text-[14px] text-indigo-600 font-bold py-2.5 hover:bg-indigo-50 rounded-xl transition-all"
                >
                  <Search className="w-4 h-4" />
                  View all results
                </button>
              </div>
            </div>
          ) : query.trim() ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
              <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mb-3">
                <Search className="w-6 h-6 text-slate-300" />
              </div>
              <p className="text-[14px] font-semibold text-slate-700">No results found</p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function ForumMobileActions({ onCreateCommunityClick }) {
  const currentUser = useSelector((state) => state.auth.user);
  const navigate = useNavigate();

  const handleCreateCommunity = () => {
    if (onCreateCommunityClick) {
      onCreateCommunityClick();
      return;
    }

    // Route/state fallback guarantees modal opening on pages where it is mounted.
    navigate('/forum', { state: { openCreateCommunityModal: true } });
  };

  return (
    <div className="flex items-center gap-2 mr-1">
      {/* Mobile Create Community Trigger */}
      <button 
        onClick={handleCreateCommunity}
        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors"
        aria-label="Create Community"
      >
        <Plus className="w-5 h-5" />
      </button>

      {/* Mobile Notification Dropdown */}
      {currentUser && (
        <div className="flex items-center justify-center">
          <NotificationDropdown />
        </div>
      )}
      
      {/* Mobile Profile Avatar */}
      {currentUser && (
        <Link 
          to={`/forum/user/${currentUser.clerkUserId}`}
          className="flex-shrink-0 block ml-1"
        >
          <img
            src={currentUser.profilePhoto || `https://ui-avatars.com/api/?name=${currentUser.fullName}&background=6366f1&color=fff`}
            alt="Profile"
            className="w-8 h-8 rounded-full border border-slate-200 object-cover shadow-sm"
          />
        </Link>
      )}
    </div>
  );
}
