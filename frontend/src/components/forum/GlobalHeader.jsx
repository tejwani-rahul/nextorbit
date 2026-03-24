import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';

export default function GlobalHeader({ onSearch }) {
  const currentUser = useSelector((state) => state.auth.user);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      if (onSearch) {
        onSearch(query);
      } else {
        // If not passing a custom search handler, we can perform a global search routing here
        console.log("Searching for:", query);
      }
    }
  };

  return (
    <div className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 py-3 flex items-center justify-between">
      
      {/* Search Bar */}
      <form onSubmit={handleSearch} className="flex-1 max-w-md relative mr-4">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input 
          type="text" 
          placeholder="Search community..." 
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-slate-100 border-none rounded-full py-2 pl-10 pr-4 text-sm text-slate-800 focus:ring-2 focus:ring-indigo-500/20 transition-all font-medium placeholder:text-slate-500"
        />
      </form>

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
  );
}
