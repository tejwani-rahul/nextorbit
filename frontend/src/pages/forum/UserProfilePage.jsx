import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../api/axios';
import PostCard from '../../components/forum/PostCard';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import { Loader2, User as UserIcon, Pencil, Check, X } from 'lucide-react';

export default function UserProfilePage() {
  const { userId } = useParams(); // Should be clerkUserId
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Separate state for profile user data and posts
  const [profileUser, setProfileUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [sort, setSort] = useState('latest');
  const [timeframe, setTimeframe] = useState('all');
  const [pagination, setPagination] = useState({ page: 1, pages: 1 });
  const feedTopRef = useRef(null);
  const shouldScrollToTopRef = useRef(false);

  // Username editing state
  const currentUser = useSelector((state) => state.auth.user);
  const isOwnProfile = currentUser?.clerkUserId === userId;
  const [editingUsername, setEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  const pageFromQuery = Number(searchParams.get('page') || '1');
  const currentPage = Number.isFinite(pageFromQuery) && pageFromQuery > 0 ? Math.floor(pageFromQuery) : 1;

  useEffect(() => {
    if (!searchParams.get('page') || Number(searchParams.get('page')) < 1) {
      const params = new URLSearchParams(searchParams);
      params.set('page', '1');
      setSearchParams(params, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  /**
   * Fetch user profile from dedicated endpoint
   * This decouples user data from posts
   */
  const fetchUserProfile = async () => {
    try {
      setProfileLoading(true);
      const res = await api.get(`/user/${userId}`);
      if (res.data.success && res.data.data) {
        setProfileUser(res.data.data);
        setLoadError(null);
      } else {
        throw new Error('Failed to load user profile');
      }
    } catch (error) {
      console.error('Failed to load user profile:', error);
      setLoadError(error.response?.data?.message || 'Failed to load user profile');
      setProfileUser(null);
    } finally {
      setProfileLoading(false);
    }
  };

  /**
   * Fetch user posts with pagination and sorting
   */
  const fetchUserPosts = async (pageNum = 1) => {
    try {
      setPostsLoading(true);
      const res = await api.get(`/posts/user/${userId}?page=${pageNum}&sort=${sort}&timeframe=${timeframe}`);
      setPosts(res.data.data);
      setPagination(res.data.pagination);
    } catch (error) {
      console.error('Failed to load user posts', error);
      setPosts([]);
    } finally {
      setPostsLoading(false);
    }
  };

  /**
   * On component mount, fetch both user profile and posts in parallel
   */
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch user profile and posts in parallel
        await Promise.all([
          fetchUserProfile(),
          fetchUserPosts(currentPage),
        ]);
      } catch (error) {
        console.error('Error during parallel fetch:', error);
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      fetchData();
    }
  }, [userId]);

  /**
   * When page or sort/timeframe changes, refetch posts only
   */
  useEffect(() => {
    if (userId && currentPage) {
      fetchUserPosts(currentPage);
    }
  }, [userId, sort, timeframe, currentPage]);

  useEffect(() => {
    // Only scroll after the target page has loaded successfully
    if (!postsLoading && shouldScrollToTopRef.current && pagination?.page === currentPage) {
      feedTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      shouldScrollToTopRef.current = false;
    }
  }, [postsLoading, pagination?.page, currentPage]);

  const goToPage = (page) => {
    if (page < 1 || page > (pagination?.pages || 1)) return;
    if (page === currentPage) return;

    shouldScrollToTopRef.current = true;
    const params = new URLSearchParams(searchParams);
    params.set('page', String(page));
    setSearchParams(params);
  };

  const onChangeSort = (newSort) => {
    setSort(newSort);
    const params = new URLSearchParams(searchParams);
    params.set('page', '1');
    setSearchParams(params);
  };

  const onChangeTimeframe = (newTimeframe) => {
    setTimeframe(newTimeframe);
    const params = new URLSearchParams(searchParams);
    params.set('page', '1');
    setSearchParams(params);
  };

  const getPageItems = (current, total) => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    if (current <= 4) {
      return [1, 2, 3, 4, 5, '...', total];
    }

    if (current >= total - 3) {
      return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
    }

    return [1, '...', current - 1, current, current + 1, '...', total];
  };

  const pageItems = getPageItems(currentPage, pagination?.pages || 1);

  /**
   * Handle username save - update profile and refresh data
   */
  const handleSaveUsername = async () => {
    if (!newUsername.trim()) return;
    setUsernameError('');
    setSavingUsername(true);
    try {
      await api.put('/user/username', { username: newUsername.trim() });
      setEditingUsername(false);
      // Refresh user profile with new username
      await fetchUserProfile();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update username';
      setUsernameError(msg);
    } finally {
      setSavingUsername(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="User Profile" />
      <main className="flex-1 h-screen relative scroll-smooth selection:bg-indigo-100 selection:text-indigo-900 w-full">
        <GlobalHeader />
        <div className="max-w-3xl mx-auto pt-6 px-4 sm:px-6 pb-20 lg:pb-8">
          
        {/* Profile Header */}
        <div className="bg-white rounded-xl mb-6 shadow-sm border border-slate-200 overflow-hidden relative">
          {/* Cover Banner */}
          <div className="w-full h-32 sm:h-48 bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600 relative">
            <div className="absolute inset-0 bg-black/10"></div>
          </div>
          
          <div className="px-6 pb-6 relative">
            {/* Avatar & Action Button */}
            <div className="flex justify-between items-end -mt-12 sm:-mt-16 mb-4">
              {profileLoading ? (
                <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 border-white bg-slate-100 shadow-md animate-pulse" />
              ) : (
                <img 
                  src={profileUser?.profilePhoto || `https://ui-avatars.com/api/?name=${profileUser?.fullName || 'User'}`} 
                  alt="Avatar"
                  className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 border-white bg-white shadow-md object-cover relative z-10"
                />
              )}
              {!isOwnProfile && (
                <button className="px-4 py-1.5 sm:px-6 sm:py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-full text-sm transition-colors">
                  Follow
                </button>
              )}
            </div>
            
            {/* User Info */}
            <div>
              <h1 className="text-2xl font-bold text-slate-900 leading-tight">
                {profileLoading ? (
                  <div className="h-8 bg-slate-200 rounded animate-pulse w-32" />
                ) : (
                  profileUser?.fullName || 'User Profile'
                )}
              </h1>
              
              {/* Username with inline edit */}
              <div className="flex items-center gap-2 mt-1">
                {editingUsername ? (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium text-sm">u/</span>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => { setNewUsername(e.target.value); setUsernameError(''); }}
                      className="border border-slate-300 rounded-md px-2 py-1 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 w-40"
                      placeholder="username"
                      autoFocus
                      maxLength={30}
                    />
                    <button
                      onClick={handleSaveUsername}
                      disabled={savingUsername || !newUsername.trim()}
                      className="p-1 text-emerald-600 hover:bg-emerald-50 rounded transition-colors disabled:opacity-50"
                      title="Save"
                    >
                      {savingUsername ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => { setEditingUsername(false); setUsernameError(''); }}
                      className="p-1 text-slate-400 hover:bg-slate-100 rounded transition-colors"
                      title="Cancel"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-slate-500 font-medium text-sm">
                      u/{profileUser?.username || profileUser?.fullName?.replace(/\s+/g, '').toLowerCase() || 'username'}
                    </p>
                    {isOwnProfile && (
                      <button
                        onClick={() => { setEditingUsername(true); setNewUsername(profileUser?.username || ''); }}
                        className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
                        title="Edit username"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
              {usernameError && (
                <p className="text-red-500 text-xs mt-1 font-medium">{usernameError}</p>
              )}
            </div>

            {/* Bio & Contribution Metrics */}
            <div className="mt-4 text-slate-700 text-sm max-w-2xl">
              {profileLoading ? (
                <div className="h-4 bg-slate-200 rounded animate-pulse w-full" />
              ) : (
                profileUser?.bio || 'Exploring the tech world. Passionate about coding, design, and building the future. Member of the community.'
              )}
            </div>
            
            {/* Contribution Metrics - Professional Inline Stats */}
            <div className="flex items-center gap-6 mt-4">
              <div className="flex items-center gap-2 text-slate-700">
                <span className="font-bold text-slate-900">
                  {profileLoading ? <Loader2 className="w-4 h-4 animate-spin inline" /> : profileUser?.contributionMetrics?.totalPosts || 0}
                </span>
                <span className="text-sm">Posts</span>
              </div>

              <div className="flex items-center gap-2 text-slate-700">
                <span className="font-bold text-slate-900">
                  {profileLoading ? <Loader2 className="w-4 h-4 animate-spin inline" /> : profileUser?.contributionMetrics?.totalComments || 0}
                </span>
                <span className="text-sm">Comments</span>
              </div>

              <div className="flex items-center gap-2 text-slate-700">
                <span className="font-bold text-slate-900">
                  {profileLoading ? <Loader2 className="w-4 h-4 animate-spin inline" /> : profileUser?.contributionMetrics?.totalUpvotesReceived || 0}
                </span>
                <span className="text-sm">Upvotes</span>
              </div>
            </div>

            {/* Most Active In - Communities Section */}
            {!profileLoading && profileUser?.topCommunities && profileUser.topCommunities.length > 0 && (
              <div className="mt-6 pt-6 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Active Communities</h3>
                <div className="flex flex-wrap gap-2">
                  {profileUser.topCommunities.map((community) => (
                    <CommunityPill key={community._id} community={community} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Tab/Filter Section */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-4 px-2">
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 shadow-sm">
            <button 
              onClick={() => onChangeSort('latest')}
              className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${sort === 'latest' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
            >
              Latest
            </button>
            <button 
              onClick={() => onChangeSort('most_viewed')}
              className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${sort === 'most_viewed' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
            >
              Top Posts
            </button>
          </div>
          
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {sort === 'most_viewed' && (
              <select 
                value={timeframe} 
                onChange={(e) => onChangeTimeframe(e.target.value)}
                className="bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-lg focus:ring-indigo-500 focus:border-indigo-500 py-2 px-3 outline-none shadow-sm transition-colors cursor-pointer"
              >
                <option value="all">All Time</option>
                <option value="1y">Past Year</option>
                <option value="6m">Past 6 Months</option>
                <option value="3m">Past 3 Months</option>
                <option value="1m">Past Month</option>
                <option value="1w">Past Week</option>
              </select>
            )}
          </div>
        </div>

        <div ref={feedTopRef} />

        {postsLoading ? (
           <div className="flex justify-center py-12">
             <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
           </div>
        ) : posts.length > 0 ? (
          <div className="space-y-4">
            {posts.map(post => (
              <PostCard key={post._id || post.id} post={post} />
            ))}

            <div className="flex items-center justify-center gap-1 sm:gap-2 mt-8 pb-4 flex-wrap">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="px-3 py-1.5 text-sm rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Prev
              </button>

              {pageItems.map((item, index) => (
                item === '...' ? (
                  <span key={`dots-${index}`} className="px-2 text-slate-400 text-sm">...</span>
                ) : (
                  <button
                    key={`page-${item}`}
                    onClick={() => goToPage(item)}
                    className={`min-w-9 px-3 py-1.5 text-sm rounded-md border transition-colors ${
                      currentPage === item
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {item}
                  </button>
                )
              ))}

              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= (pagination?.pages || 1)}
                className="px-3 py-1.5 text-sm rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>

            {!postsLoading && (pagination?.pages || 1) > 1 && (
              <div className="text-center text-xs text-slate-500 -mt-2 pb-2">
                Page {currentPage} of {pagination.pages}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full flex items-center justify-center mx-auto mb-4 text-indigo-400 border border-indigo-100">
               <UserIcon className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-2">
              {profileUser?.fullName || 'This user'} hasn't posted yet
            </h3>
            <p className="text-slate-500 text-sm">
              Check back later to see {isOwnProfile ? 'your' : 'their'} posts!
            </p>
          </div>
        )}

      </div>
      </main>
    </div>
  );
}

/**
 * CommunityPill Component - Displays a community card with icon and name
 * Shows activity count and links to community
 */
function CommunityPill({ community }) {
  const navigate = useNavigate();

  return (
    <button
      onClick={() => navigate(`/forum/community/${community.slug}`)}
      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-br from-slate-50 to-slate-100 hover:from-indigo-50 hover:to-indigo-100 border border-slate-200 hover:border-indigo-300 rounded-full transition-all duration-200 group"
    >
      {community.avatar ? (
        <img 
          src={community.avatar} 
          alt={community.name}
          className="w-6 h-6 rounded-full object-cover"
        />
      ) : (
        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
          {community.name?.[0]?.toUpperCase()}
        </div>
      )}
      <span className="font-medium text-slate-700 group-hover:text-indigo-700 transition-colors">
        {community.name}
      </span>
      {community.postCount && (
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 group-hover:bg-indigo-200 text-slate-600 group-hover:text-indigo-700 transition-colors font-medium">
          {community.postCount}
        </span>
      )}
    </button>
  );
}
