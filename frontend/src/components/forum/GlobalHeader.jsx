import React, { useState, useEffect, useRef } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../api/axios';
import NotificationDropdown from './NotificationDropdown';

export default function GlobalHeader() {
  const currentUser = useSelector((state) => state.auth.user);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  const navigate = useNavigate();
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
    <div className="bg-white/70 backdrop-blur-xl border-b border-slate-200/60 sticky top-[56px] lg:top-0 z-40 px-4 sm:px-8 py-3 flex items-center justify-between mt-[56px] lg:mt-0 transition-all font-sans">
      
      {/* Search Bar */}
      <div ref={dropdownRef} className="flex-1 max-w-xl relative mr-4 sm:mr-6">
        <form onSubmit={handleSearch} className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <Search className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors duration-300" />
          </div>
          <input 
            type="text" 
            placeholder="Search communities, posts, or users..." 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => { if (preview) setShowDropdown(true); }}
            className="w-full bg-slate-50/80 border border-slate-200/60 hover:border-indigo-200 hover:bg-white rounded-2xl py-2.5 pl-10 pr-4 text-[15px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-400 focus:bg-white transition-all shadow-sm"
          />
          {/* Optional Search Shortcut Hint for Desktop */}
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none hidden sm:flex">
            <span className="text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200/60 rounded px-1.5 py-0.5">/</span>
          </div>
        </form>

        {/* Search Preview Dropdown */}
        {showDropdown && (
          <div className="absolute top-[calc(100%+8px)] left-0 right-0 mt-1 bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 max-h-[450px] overflow-y-auto z-50 transform origin-top animate-in fade-in slide-in-from-top-2 duration-200">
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
                          className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all group/item"
                        >
                          <img
                            src={user.profilePhoto || `https://ui-avatars.com/api/?name=${user.fullName}&background=6366f1&color=fff&size=40`}
                            className="w-9 h-9 rounded-full object-cover ring-2 ring-transparent group-hover/item:ring-indigo-100 transition-all"
                            alt=""
                          />
                          <div>
                            <p className="text-sm font-semibold text-slate-800 group-hover/item:text-indigo-600 transition-colors">{user.fullName}</p>
                            {user.username && <p className="text-[13px] text-slate-500">u/{user.username}</p>}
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
                          className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all group/item"
                        >
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center text-indigo-600 text-sm font-bold flex-shrink-0 shadow-inner group-hover/item:shadow-sm transition-all">
                            {c.name?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-800 group-hover/item:text-indigo-600 transition-colors">n/{c.name}</p>
                            <p className="text-[13px] text-slate-500">{c.memberCount || 0} members</p>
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
                          className="block px-3 py-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all group/item"
                        >
                          <p className="text-sm font-medium text-slate-700 group-hover/item:text-indigo-700 line-clamp-2 leading-snug">{post.content || 'Untitled post'}</p>
                          <p className="text-[12px] text-slate-400 mt-1.5 flex items-center gap-1">
                            <span>Posted by</span>
                            <span className="font-medium text-slate-500">{post.author?.fullName || 'Unknown'}</span>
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
                    View all results for "{query}"
                  </button>
                </div>
              </div>
            ) : query.trim() ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mb-3">
                  <Search className="w-6 h-6 text-slate-300" />
                </div>
                <p className="text-[15px] font-semibold text-slate-700">No results found</p>
                <p className="text-sm text-slate-500 mt-1">We couldn't find anything matching "{query}"</p>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Actions: Notifications & Profile */}
      <div className="flex items-center gap-4 sm:gap-6">
        {currentUser && (
          <div className="relative z-50">
            <NotificationDropdown />
          </div>
        )}
        
        {/* User Profile Anchor */}
        {currentUser && (
          <Link 
            to={`/forum/user/${currentUser.clerkUserId}`}
            className="flex-shrink-0 relative group block"
          >
            <div className="absolute inset-0 bg-indigo-500 rounded-full blur opacity-0 group-hover:opacity-40 transition-opacity duration-300"></div>
            <img
              src={currentUser.profilePhoto || `https://ui-avatars.com/api/?name=${currentUser.fullName}`}
              alt="Profile"
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 border-slate-100/50 object-cover shadow-sm group-hover:scale-105 transition-all duration-300 z-10"
            />
            <span
              className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full shadow-sm z-20"
              aria-label="Online"
              title="Online"
            />
          </Link>
        )}
      </div>
    </div>
  );
}
