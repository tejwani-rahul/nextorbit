import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import api from '../../api/axios';
import PostCard from '../../components/forum/PostCard';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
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
      className="flex items-center gap-3 p-4 bg-white rounded-lg border border-slate-200 hover:border-indigo-300 hover:shadow-sm transition-all"
    >
      <img
        src={user.profilePhoto || `https://ui-avatars.com/api/?name=${user.fullName}&background=6366f1&color=fff`}
        alt={user.fullName}
        className="w-10 h-10 rounded-full object-cover"
      />
      <div className="min-w-0">
        <p className="font-semibold text-slate-900 text-sm truncate">{user.fullName}</p>
        {user.username && (
          <p className="text-xs text-slate-500">u/{user.username}</p>
        )}
      </div>
    </Link>
  );

  const renderCommunityCard = (community) => (
    <Link
      key={community.id || community._id}
      to={`/forum/community/${community.slug || community.id || community._id}`}
      className="flex items-center gap-3 p-4 bg-white rounded-lg border border-slate-200 hover:border-indigo-300 hover:shadow-sm transition-all"
    >
      <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-sm flex-shrink-0">
        {community.avatar?.url ? (
          <img src={community.avatar.url} alt={community.name} className="w-10 h-10 rounded-full object-cover" />
        ) : (
          community.name?.charAt(0).toUpperCase()
        )}
      </div>
      <div className="min-w-0">
        <p className="font-semibold text-slate-900 text-sm truncate">n/{community.name}</p>
        <p className="text-xs text-slate-500">{community.memberCount || 0} members</p>
      </div>
    </Link>
  );

  const hasTopResults = topResults.posts.length > 0 || topResults.users.length > 0 || topResults.communities.length > 0;

  return (
    <div className="min-h-screen bg-[#DAE0E6] flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Search" />
      <main className="flex-1 h-screen relative scroll-smooth selection:bg-indigo-100 selection:text-indigo-900 w-full">
        <GlobalHeader />
        <div className="max-w-3xl mx-auto pt-6 px-4 sm:px-6 pb-20 lg:pb-8">
          {/* Search query info */}
          {query && (
            <h1 className="text-xl font-bold text-slate-900 mb-4">
              Search results for "<span className="text-indigo-600">{query}</span>"
            </h1>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 shadow-sm mb-6 overflow-x-auto hide-scrollbar sm:flex-wrap whitespace-nowrap">
            {TABS.map(tab => (
              <button
                key={tab.key}
                onClick={() => switchTab(tab.key)}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-md transition-colors ${
                  activeTab === tab.key
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
          ) : !query.trim() ? (
            <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm">
              <Search className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-slate-800 mb-2">Search the community</h3>
              <p className="text-slate-500 text-sm">Find posts, users, and communities.</p>
            </div>
          ) : activeTab === 'all' ? (
            // "All" tab — show top 3 of each
            hasTopResults ? (
              <div className="space-y-6">
                {topResults.posts.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide">Posts</h2>
                      <button onClick={() => switchTab('posts')} className="text-xs text-indigo-600 font-semibold hover:underline">See all</button>
                    </div>
                    <div className="space-y-2">
                      {topResults.posts.map(post => <PostCard key={post.id || post._id} post={post} />)}
                    </div>
                  </div>
                )}
                {topResults.users.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide">Users</h2>
                      <button onClick={() => switchTab('users')} className="text-xs text-indigo-600 font-semibold hover:underline">See all</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {topResults.users.map(renderUserCard)}
                    </div>
                  </div>
                )}
                {topResults.communities.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide">Communities</h2>
                      <button onClick={() => switchTab('communities')} className="text-xs text-indigo-600 font-semibold hover:underline">See all</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {topResults.communities.map(renderCommunityCard)}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm">
                <Search className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-slate-800 mb-2">No results found</h3>
                <p className="text-slate-500 text-sm">Try different keywords or check your spelling.</p>
              </div>
            )
          ) : (
            // Individual tab — paginated results
            <>
              {tabResults.length > 0 ? (
                <div className="space-y-3">
                  {activeTab === 'posts' && tabResults.map(post => <PostCard key={post.id || post._id} post={post} />)}
                  {activeTab === 'users' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {tabResults.map(renderUserCard)}
                    </div>
                  )}
                  {activeTab === 'communities' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {tabResults.map(renderCommunityCard)}
                    </div>
                  )}

                  {/* Pagination */}
                  {pagination.pages > 1 && (
                    <div className="flex items-center justify-center gap-2 mt-6 pt-4">
                      <button
                        onClick={() => goToPage(page - 1)}
                        disabled={page <= 1}
                        className="px-3 py-1.5 text-sm rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Prev
                      </button>
                      <span className="text-sm text-slate-600">
                        Page {page} of {pagination.pages}
                      </span>
                      <button
                        onClick={() => goToPage(page + 1)}
                        disabled={page >= pagination.pages}
                        className="px-3 py-1.5 text-sm rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm">
                  <Search className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                  <h3 className="text-lg font-bold text-slate-800 mb-2">No {activeTab} found</h3>
                  <p className="text-slate-500 text-sm">Try different keywords or check your spelling.</p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
