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
    <div className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-[56px] lg:top-0 z-30 px-3 sm:px-6 py-3 flex items-center justify-between mt-[56px] lg:mt-0">
      
      {/* Search Bar */}
      <div ref={dropdownRef} className="flex-1 max-w-md relative mr-2 sm:mr-4">
        <form onSubmit={handleSearch}>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
          <input 
            type="text" 
            placeholder="Search community..." 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => { if (preview) setShowDropdown(true); }}
            className="w-full bg-slate-100 border-none rounded-full py-2 pl-10 pr-4 text-sm text-slate-800 focus:ring-2 focus:ring-indigo-500/20 transition-all font-medium placeholder:text-slate-500"
          />
        </form>

        {/* Search Preview Dropdown */}
        {showDropdown && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-lg shadow-xl border border-slate-200 max-h-[400px] overflow-y-auto z-50">
            {searching ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
              </div>
            ) : hasResults ? (
              <div className="p-2">
                {preview.users?.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide px-2 py-1">Users</p>
                    {preview.users.map(user => (
                      <Link
                        key={user.id || user._id}
                        to={`/forum/user/${user.clerkUserId}`}
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-2.5 px-2 py-2 rounded-md hover:bg-slate-50 transition-colors"
                      >
                        <img
                          src={user.profilePhoto || `https://ui-avatars.com/api/?name=${user.fullName}&background=6366f1&color=fff&size=32`}
                          className="w-7 h-7 rounded-full object-cover"
                          alt=""
                        />
                        <div>
                          <p className="text-sm font-medium text-slate-800">{user.fullName}</p>
                          {user.username && <p className="text-xs text-slate-500">u/{user.username}</p>}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
                {preview.communities?.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide px-2 py-1">Communities</p>
                    {preview.communities.map(c => (
                      <Link
                        key={c.id || c._id}
                        to={`/forum/community/${c.slug || c.id || c._id}`}
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-2.5 px-2 py-2 rounded-md hover:bg-slate-50 transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-xs font-bold flex-shrink-0">
                          {c.name?.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-800">n/{c.name}</p>
                          <p className="text-xs text-slate-500">{c.memberCount || 0} members</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
                {preview.posts?.length > 0 && (
                  <div className="mb-1">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide px-2 py-1">Posts</p>
                    {preview.posts.map(post => (
                      <Link
                        key={post.id || post._id}
                        to={`/forum/post/${post.id || post._id}`}
                        onClick={() => setShowDropdown(false)}
                        className="block px-2 py-2 rounded-md hover:bg-slate-50 transition-colors"
                      >
                        <p className="text-sm text-slate-800 line-clamp-1">{post.content?.slice(0, 80) || 'Untitled post'}</p>
                        <p className="text-xs text-slate-500 mt-0.5">by {post.author?.fullName || 'Unknown'}</p>
                      </Link>
                    ))}
                  </div>
                )}
                <div className="border-t border-slate-100 pt-1 mt-1">
                  <button
                    onClick={handleSearch}
                    className="w-full text-center text-sm text-indigo-600 font-semibold py-2 hover:bg-indigo-50 rounded-md transition-colors"
                  >
                    View all results for "{query}"
                  </button>
                </div>
              </div>
            ) : query.trim() ? (
              <div className="text-center py-6 text-sm text-slate-500">
                No results found for "{query}"
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Actions: Notifications & Profile */}
      <div className="flex items-center gap-3">
        {currentUser && <NotificationDropdown />}
        
        {/* User Profile Anchor */}
        {currentUser && (
          <Link 
            to={`/forum/user/${currentUser.clerkUserId}`}
            className="flex-shrink-0 relative group"
          >
            <img 
              src={currentUser.profilePhoto || `https://ui-avatars.com/api/?name=${currentUser.fullName}`} 
              alt="Profile" 
              className="w-10 h-10 rounded-full border border-slate-200 object-cover shadow-sm group-hover:ring-2 ring-indigo-500 ring-offset-2 transition-all"
            />
            <span
              className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full shadow-sm"
              aria-label="Online"
              title="Online"
            />
          </Link>
        )}
      </div>
    </div>
  );
}
