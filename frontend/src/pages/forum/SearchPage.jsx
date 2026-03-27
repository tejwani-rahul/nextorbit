import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../../api/axios';
import PostCard from '../../components/forum/PostCard';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import ForumMobileActions, { ForumMobileSearchBar } from '../../components/forum/ForumMobileActions';
import { Loader2, Search, Users, FileText, User as UserIcon } from 'lucide-react';

const TABS = [
  { key: 'all', label: 'All', icon: Search },
  { key: 'posts', label: 'Posts', icon: FileText },
  { key: 'users', label: 'Users', icon: UserIcon },
  { key: 'communities', label: 'Communities', icon: Users },
];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const activeTab = searchParams.get('tab') || 'all';
  const page = Number(searchParams.get('page') || '1');

  const [topResults, setTopResults] = useState({ posts: [], users: [], communities: [] });
  const [tabResults, setTabResults] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(false);

  const fetchResults = useCallback(async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      if (activeTab === 'all') {
        const res = await api.get(`/search/top?q=${encodeURIComponent(query)}`);
        setTopResults(res.data.data);
        setTabResults([]);
      } else {
        const res = await api.get(`/search/${activeTab}?q=${encodeURIComponent(query)}&page=${page}&limit=10`);
        setTabResults(res.data.data);
        setPagination(res.data.pagination);
        setTopResults({ posts: [], users: [], communities: [] });
      }
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setLoading(false);
    }
  }, [query, activeTab, page]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const switchTab = (tab) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', tab);
    params.set('page', '1');
    setSearchParams(params);
  };

  const goToPage = (p) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', String(p));
    setSearchParams(params);
  };

  const renderUserCard = (user) => (
    <Link
      key={user.id || user._id}
      to={`/forum/user/${user.clerkUserId}`}
      className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200/60 hover:border-indigo-200 hover:shadow-md transition-all duration-300 group"
    >
      <img
        src={user.profilePhoto || `https://ui-avatars.com/api/?name=${user.fullName}&background=6366f1&color=fff`}
        alt={user.fullName}
        className="w-12 h-12 rounded-full object-cover ring-2 ring-transparent group-hover:ring-indigo-100 transition-all"
      />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-slate-800 text-[15px] group-hover:text-indigo-600 transition-colors truncate">{user.fullName}</p>
        {user.username && (
          <p className="text-[13px] font-medium text-slate-500 truncate">u/{user.username}</p>
        )}
      </div>
    </Link>
  );

  const renderCommunityCard = (community) => (
    <Link
      key={community.id || community._id}
      to={`/forum/community/${community.slug || community.id || community._id}`}
      className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200/60 hover:border-indigo-200 hover:shadow-md transition-all duration-300 group"
    >
      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center text-indigo-600 font-extrabold text-lg flex-shrink-0 shadow-inner group-hover:shadow-sm transition-all overflow-hidden border-2 border-white ring-2 ring-transparent group-hover:ring-indigo-100">
        {community.avatar?.url ? (
          <img src={community.avatar.url} alt={community.name} className="w-full h-full object-cover" />
        ) : (
          community.name?.charAt(0).toUpperCase()
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-slate-800 text-[15px] group-hover:text-indigo-600 transition-colors truncate">n/{community.name}</p>
        <p className="text-[13px] font-medium text-slate-500 truncate">{community.memberCount || 0} members</p>
      </div>
    </Link>
  );

  const hasTopResults = topResults.posts.length > 0 || topResults.users.length > 0 || topResults.communities.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row font-sans">
      <DashboardNavbar 
        mobileCenterContent={<ForumMobileSearchBar />}
        mobileActions={<ForumMobileActions />}
      />
      <main className="flex-1 h-screen relative scroll-smooth selection:bg-indigo-100 selection:text-indigo-900 w-full overflow-x-hidden pt-14 lg:pt-0">
        <GlobalHeader />
        <div className="max-w-[1000px] mx-auto pt-6 px-4 sm:px-6 pb-24 lg:pb-12">
          
          {/* Search query info */}
          {query && (
            <h1 className="text-2xl font-extrabold text-slate-900 mb-6 tracking-tight">
              Search results for <span className="text-indigo-600">"{query}"</span>
            </h1>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/60 shadow-sm mb-8 overflow-x-auto hide-scrollbar sm:flex-wrap whitespace-nowrap">
            {TABS.map(tab => (
              <button
                key={tab.key}
                onClick={() => switchTab(tab.key)}
                className={`flex items-center gap-2 px-5 py-2.5 text-[14px] font-bold rounded-xl transition-all duration-200 ${
                  activeTab === tab.key
                    ? 'bg-indigo-50 text-indigo-600 shadow-sm ring-1 ring-indigo-100'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                <tab.icon className={`w-4 h-4 ${activeTab === tab.key ? 'text-indigo-500' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="w-10 h-10 animate-spin text-indigo-500" />
            </div>
          ) : !query.trim() ? (
            <div className="bg-white rounded-3xl p-16 text-center border border-slate-200/60 shadow-sm">
              <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-5 border border-slate-100 shadow-inner">
                <Search className="w-10 h-10 text-slate-400" />
              </div>
              <h3 className="text-xl font-extrabold text-slate-800 mb-2">Search the community</h3>
              <p className="text-slate-500 text-[15px] font-medium">Find posts, users, and communities.</p>
            </div>
          ) : activeTab === 'all' ? (
            // "All" tab — show top 3 of each
            hasTopResults ? (
              <div className="space-y-10">
                {topResults.posts.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-4 border-b border-slate-200/60 pb-2">
                      <h2 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-400" /> Posts
                      </h2>
                      <button onClick={() => switchTab('posts')} className="text-[13px] text-indigo-600 font-bold hover:text-indigo-700 bg-indigo-50 px-3 py-1 rounded-lg hover:bg-indigo-100 transition-colors">See all</button>
                    </div>
                    <div className="space-y-4">
                      {topResults.posts.map(post => <PostCard key={post.id || post._id} post={post} />)}
                    </div>
                  </div>
                )}
                {topResults.users.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-4 border-b border-slate-200/60 pb-2">
                      <h2 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
                        <UserIcon className="w-4 h-4 text-slate-400" /> Users
                      </h2>
                      <button onClick={() => switchTab('users')} className="text-[13px] text-indigo-600 font-bold hover:text-indigo-700 bg-indigo-50 px-3 py-1 rounded-lg hover:bg-indigo-100 transition-colors">See all</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {topResults.users.map(renderUserCard)}
                    </div>
                  </div>
                )}
                {topResults.communities.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-4 border-b border-slate-200/60 pb-2">
                      <h2 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
                        <Users className="w-4 h-4 text-slate-400" /> Communities
                      </h2>
                      <button onClick={() => switchTab('communities')} className="text-[13px] text-indigo-600 font-bold hover:text-indigo-700 bg-indigo-50 px-3 py-1 rounded-lg hover:bg-indigo-100 transition-colors">See all</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {topResults.communities.map(renderCommunityCard)}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-16 text-center border border-slate-200/60 shadow-sm mt-4">
                <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-5 border border-slate-100 shadow-inner">
                  <Search className="w-10 h-10 text-slate-400" />
                </div>
                <h3 className="text-xl font-extrabold text-slate-800 mb-2">No results found</h3>
                <p className="text-slate-500 text-[15px] font-medium">Try different keywords or check your spelling.</p>
              </div>
            )
          ) : (
            // Individual tab — paginated results
            <>
              {tabResults.length > 0 ? (
                <div className="space-y-4">
                  {activeTab === 'posts' && tabResults.map(post => <PostCard key={post.id || post._id} post={post} />)}
                  {activeTab === 'users' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {tabResults.map(renderUserCard)}
                    </div>
                  )}
                  {activeTab === 'communities' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {tabResults.map(renderCommunityCard)}
                    </div>
                  )}

                  {/* Pagination */}
                  {pagination.pages > 1 && (
                    <div className="flex items-center justify-center gap-3 mt-8 pb-8">
                      <button
                        onClick={() => goToPage(page - 1)}
                        disabled={page <= 1}
                        className="px-4 py-2 text-[14px] font-bold rounded-xl border border-slate-200/60 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all"
                      >
                        Previous
                      </button>
                      <span className="text-[14px] font-medium text-slate-500 bg-slate-100 px-4 py-2 rounded-xl">
                        Page {page} of {pagination.pages}
                      </span>
                      <button
                        onClick={() => goToPage(page + 1)}
                        disabled={page >= pagination.pages}
                        className="px-4 py-2 text-[14px] font-bold rounded-xl border border-slate-200/60 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-3xl p-16 text-center border border-slate-200/60 shadow-sm mt-4">
                  <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-5 border border-slate-100 shadow-inner">
                    <Search className="w-10 h-10 text-slate-400" />
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-800 mb-2">No {activeTab} found</h3>
                  <p className="text-slate-500 text-[15px] font-medium">Try different keywords or check your spelling.</p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
