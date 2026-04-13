import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../../api/axios';
import PostCard from '../../components/forum/PostCard';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import ForumMobileActions, { ForumMobileSearchBar } from '../../components/forum/ForumMobileActions';
import CreatePostWidget from '../../components/forum/CreatePostWidget';
import { Loader2, User as UserIcon, Users, X, CalendarDays, MessagesSquare, Award, ThumbsUp, Activity, ArrowRight, ChevronRight, ChevronLeft, Image as ImageIcon, Link as LinkIcon } from 'lucide-react';

export default function UserProfilePage() {
  const { userId } = useParams(); // Should be clerkUserId
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate(); // Used for Edit Profile routing

  // Separate state for profile user data and posts
  const [profileUser, setProfileUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [feedType, setFeedType] = useState('posts');
  const [sort, setSort] = useState('latest');
  const [timeframe, setTimeframe] = useState('all');
  const [pagination, setPagination] = useState({ page: 1, pages: 1 });
  const [showCommunitiesModal, setShowCommunitiesModal] = useState(false);
  const [commPage, setCommPage] = useState(1);
  const feedTopRef = useRef(null);
  const shouldScrollToTopRef = useRef(false);

  // Username editing state
  const currentUser = useSelector((state) => state.auth.user);
  const isOwnProfile = currentUser?.clerkUserId === userId;

  // Follow state
  const [isFollowing, setIsFollowing] = useState(false);
  const [isFollowingViewer, setIsFollowingViewer] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [followLoading, setFollowLoading] = useState(false);
  const [followHover, setFollowHover] = useState(false);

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
        // Hydrate follow state from profile response
        if (res.data.data.followStats) {
          setIsFollowing(res.data.data.followStats.isFollowing || false);
          setIsFollowingViewer(res.data.data.followStats.isFollowingViewer || false);
          setFollowerCount(res.data.data.followStats.followerCount || 0);
          setFollowingCount(res.data.data.followStats.followingCount || 0);
        }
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
      const res = await api.get(`/posts/user/${userId}?page=${pageNum}&sort=${sort}&timeframe=${timeframe}&type=${feedType}`);
      setPosts(res.data.data);
      setPagination(res.data.pagination);
    } catch (error) {
      console.error('Failed to load user posts', error);
      setPosts([]);
    } finally {
      setPostsLoading(false);
    }
  };

  const memberSince = profileUser?.createdAt
    ? new Date(profileUser.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    : 'Unknown';

  const handleFollowToggle = async () => {
    if (followLoading || isOwnProfile) return;
    setFollowLoading(true);

    // Optimistic update
    const wasFollowing = isFollowing;
    setIsFollowing(!wasFollowing);
    setFollowerCount((c) => (wasFollowing ? Math.max(0, c - 1) : c + 1));

    try {
      const res = await api.post(`/follow/${userId}`);
      if (res.data.success) {
        setIsFollowing(res.data.data.isFollowing);
        if (res.data.data.followerCount !== undefined) {
          setFollowerCount(res.data.data.followerCount);
        }
      }
    } catch (err) {
      // Revert optimistic update
      setIsFollowing(wasFollowing);
      setFollowerCount((c) => (wasFollowing ? c + 1 : Math.max(0, c - 1)));
      console.error('Follow toggle failed:', err);
    } finally {
      setFollowLoading(false);
    }
  };

  /**
   * On component mount, fetch both user profile and posts in parallel
   */
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch user profile and posts in parallel
        await Promise.all([
          fetchUserProfile(),
          fetchUserPosts(currentPage),
        ]);
      } catch (error) {
        console.error('Error during parallel fetch:', error);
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
  }, [userId, sort, timeframe, feedType, currentPage]);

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
    if (sort === newSort) return;
    setSort(newSort);
    const params = new URLSearchParams(searchParams);
    params.set('page', '1');
    setSearchParams(params);
  };

  const onChangeTimeframe = (newTimeframe) => {
    if (timeframe === newTimeframe) return;
    setTimeframe(newTimeframe);
    const params = new URLSearchParams(searchParams);
    params.set('page', '1');
    setSearchParams(params);
  };

  const onChangeFeedType = (type) => {
    if (feedType === type) return;
    setFeedType(type);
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

  // Community pagination
  const COMM_PER_PAGE = 5;
  const currentComms = profileUser?.topCommunities?.slice((commPage - 1) * COMM_PER_PAGE, commPage * COMM_PER_PAGE) || [];
  const commTotalPages = Math.ceil((profileUser?.topCommunities?.length || 0) / COMM_PER_PAGE);

  const handlePostVoteUpdate = (postId, updatedVotes) => {
    setPosts((prevPosts) =>
      prevPosts.map((postItem) => {
        const id = postItem._id || postItem.id;
        if (id !== postId) return postItem;
        return {
          ...postItem,
          upvotes: updatedVotes.upvotes || [],
          downvotes: updatedVotes.downvotes || [],
        };
      })
    );
  };

  const profileBannerUrl = profileUser?.profileBanner?.url || '';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row font-sans">
      <DashboardNavbar
        mobileCenterContent={<ForumMobileSearchBar />}
        mobileActions={<ForumMobileActions />}
      />
      <main className="flex-1 h-screen relative scroll-smooth selection:bg-indigo-100 selection:text-indigo-900 w-full overflow-y-auto pt-14 lg:pt-0">
        <GlobalHeader />

        <div className="max-w-6xl mx-auto pt-6 px-4 sm:px-6 pb-20 lg:pb-8">

          {/* Top Integrated Banner Header */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden mb-6">
            <div className="w-full h-32 sm:h-48 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 relative">
              {profileBannerUrl ? (
                <img
                  src={profileBannerUrl}
                  alt="Profile banner"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700" />
              )}
              <div className="absolute inset-0 bg-black/10 mix-blend-overlay"></div>
              {/* Decorative abstract pattern overlay */}
              <svg className="absolute inset-0 w-full h-full opacity-20" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <pattern id="grid-pattern" width="30" height="30" patternUnits="userSpaceOnUse">
                    <circle cx="2" cy="2" r="1.5" fill="white" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#grid-pattern)" />
              </svg>
            </div>

            <div className="px-6 sm:px-10 pb-6 relative">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-16 mb-2">

                {/* Avatar and Name */}
                <div className="flex items-end gap-5">
                  {profileLoading ? (
                    <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl border-4 border-white bg-slate-100 shadow-lg animate-pulse relative z-10" />
                  ) : (
                    <img
                      src={profileUser?.profilePhoto || `https://ui-avatars.com/api/?name=${profileUser?.fullName || 'User'}`}
                      alt="Avatar"
                      className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl border-4 border-white bg-white shadow-lg object-cover relative z-10 -rotate-2 hover:rotate-0 transition-transform duration-300"
                    />
                  )}

                  <div className="mb-2">
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight tracking-tight">
                      {profileLoading ? (
                        <div className="h-8 bg-slate-200 rounded animate-pulse w-48 mb-2" />
                      ) : (
                        profileUser?.fullName || 'User Profile'
                      )}
                    </h1>

                    {/* Username */}
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex items-center gap-2">
                        <p className="text-indigo-600 font-semibold text-sm bg-indigo-50 px-3 py-1 rounded-full border border-indigo-100/50">
                          @{profileUser?.username || profileUser?.fullName?.replace(/\s+/g, '').toLowerCase() || 'username'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cover Actions */}
                <div className="flex gap-3 mb-2">
                  {!isOwnProfile ? (
                    <button
                      onClick={handleFollowToggle}
                      disabled={followLoading}
                      aria-busy={followLoading}
                      aria-label={followLoading
                        ? (isFollowing ? 'Following...' : 'Unfollowing...')
                        : (isFollowing
                          ? (followHover ? 'Unfollow' : 'Following')
                          : (isFollowingViewer ? 'Follow Back' : 'Follow'))}
                      onMouseEnter={() => setFollowHover(true)}
                      onMouseLeave={() => setFollowHover(false)}
                      className={`px-6 py-2.5 font-semibold rounded-xl text-sm transition-all shadow-sm active:scale-95 disabled:opacity-60 ${isFollowing
                          ? followHover
                            ? 'bg-red-50 border border-red-300 text-red-600 hover:bg-red-100'
                            : 'bg-white border border-emerald-300 text-emerald-700'
                          : 'bg-slate-900 hover:bg-slate-800 text-white hover:shadow-md'
                        }`}
                      id="follow-toggle-button"
                    >
                      {followLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin mx-auto" aria-hidden="true" />
                          <span className="sr-only">{isFollowing ? 'Following...' : 'Unfollowing...'}</span>
                        </>
                      ) : isFollowing ? (
                        followHover ? 'Unfollow' : 'Following'
                      ) : (
                        isFollowingViewer ? 'Follow Back' : 'Follow'
                      )}
                    </button>
                  ) : (
                    <button
                      onClick={() => navigate('/settings/profile')}
                      className="px-6 py-2.5 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-semibold rounded-xl text-sm transition-all shadow-sm active:scale-95"
                    >
                      Edit Profile
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Layout Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* Left Sidebar Info Card */}
            <div className="lg:col-span-4 space-y-6">

              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200">
                <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <UserIcon className="w-5 h-5 text-indigo-500" />
                  About
                </h3>

                <div className="text-slate-600 text-sm leading-relaxed mb-6">
                  {profileLoading ? (
                    <div className="space-y-2">
                      <div className="h-4 bg-slate-200 rounded animate-pulse w-full" />
                      <div className="h-4 bg-slate-200 rounded animate-pulse w-4/5" />
                    </div>
                  ) : (
                    <p>{profileUser?.bio || 'No bio available.'}</p>
                  )}
                </div>

                {/* Details List */}
                <div className="space-y-4 pt-4 border-t border-slate-100">
                  <div className="flex items-center gap-3 text-slate-600 text-sm">
                    <CalendarDays className="w-4 h-4 text-slate-400" />
                    <span>Member since <span className="font-medium text-slate-900">{memberSince}</span></span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600 text-sm">
                    <Users className="w-4 h-4 text-slate-400" />
                    {profileLoading ? (
                      <div className="flex items-center gap-4">
                        <div className="h-4 bg-slate-200 rounded animate-pulse w-24" />
                        <div className="h-4 bg-slate-200 rounded animate-pulse w-24" />
                      </div>
                    ) : (
                      <div className="flex items-center gap-4">
                        <span><span className="font-bold text-slate-900">{followerCount}</span> Followers</span>
                        <span><span className="font-bold text-slate-900">{followingCount}</span> Following</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3-Column Contribution Stats */}
                <div className="mt-6 pt-6 border-t border-slate-100">
                  <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-4">Contributions</h4>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">

                    {/* Votes (Highlight) */}
                    <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-3 rounded-2xl border border-indigo-100 text-center shadow-sm flex flex-col justify-center items-center group hover:shadow-md transition-all relative overflow-hidden">
                      <div className="absolute -right-2 -top-2 w-10 h-10 bg-indigo-500/10 rounded-full blur-xl group-hover:bg-indigo-500/20 transition-all"></div>
                      <Award className="w-5 h-5 text-indigo-500 mb-1.5 group-hover:scale-110 group-hover:rotate-3 transition-transform relative z-10" />
                      <div className="text-xl font-black text-indigo-700 leading-none relative z-10">
                        {profileLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : profileUser?.contributionMetrics?.totalVotesReceived || 0}
                      </div>
                      <div className="text-[10px] font-bold text-indigo-900/60 mt-1.5 uppercase tracking-wider relative z-10">Votes</div>
                    </div>

                    {/* Posts */}
                    <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-center hover:bg-slate-100 transition-colors flex flex-col justify-center items-center">
                      <MessagesSquare className="w-4 h-4 text-slate-400 mb-1.5" />
                      <div className="text-lg font-bold text-slate-900 leading-none">
                        {profileLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : profileUser?.contributionMetrics?.totalPosts || 0}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 mt-1.5 uppercase tracking-wider">Posts</div>
                    </div>

                    {/* Communities */}
                    <button
                      onClick={() => {
                        if (profileUser?.topCommunities?.length > 0) {
                          setShowCommunitiesModal(true);
                          setCommPage(1);
                        }
                      }}
                      className={`bg-slate-50 p-2 sm:p-3 rounded-2xl border border-slate-100 text-center transition-colors flex flex-col justify-center items-center ${profileUser?.topCommunities?.length > 0 ? 'hover:bg-slate-100 cursor-pointer group' : 'cursor-default'}`}
                    >
                      {profileLoading ? (
                        <div className="h-6 flex items-center justify-center mb-1.5">
                          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                        </div>
                      ) : profileUser?.topCommunities?.length > 0 ? (
                        <div className="flex items-center justify-center -space-x-2 mb-1.5 h-6">
                          {profileUser.topCommunities.slice(0, 2).map((community, idx) => (
                            <div key={community._id || idx} className="w-6 h-6 rounded-full border-2 border-white bg-slate-200 overflow-hidden flex items-center justify-center z-10 shrink-0 shadow-sm relative">
                              {community.avatar ? (
                                <img src={community.avatar} alt="Comm" className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-[10px] font-bold text-slate-500 bg-gradient-to-br from-indigo-100 to-purple-100 w-full h-full flex items-center justify-center">
                                  {community.name?.charAt(0).toUpperCase()}
                                </span>
                              )}
                            </div>
                          ))}
                          {profileUser.topCommunities.length > 2 && (
                            <div className="w-6 h-6 rounded-full border-2 border-white bg-slate-100 text-[10px] font-bold text-slate-500 flex items-center justify-center z-10 shrink-0">
                              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          )}
                          {profileUser.topCommunities.length <= 2 && (
                            <div className="w-6 h-6 rounded-full border-2 border-white bg-slate-50 text-[10px] bg-slate-100 text-slate-400 flex items-center justify-center z-10 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="h-6 flex items-center justify-center mb-1.5">
                          <span className="text-lg font-bold text-slate-900 leading-none">0</span>
                        </div>
                      )}

                      <div className="text-[10px] font-bold text-slate-500 mt-1.5 uppercase tracking-wider">Communities</div>
                    </button>

                  </div>
                </div>
              </div>
            </div>

            {/* Right Main Feed */}
            <div className="lg:col-span-8 flex flex-col min-h-0">

              {/* Create Post Input Bar for Own Profile */}
              {isOwnProfile && (
                !showCreatePost ? (
                  <div className="bg-white rounded-2xl p-2 shadow-sm border border-slate-200 mb-6 flex items-center gap-2">
                    <div className="w-10 h-10 rounded-full bg-slate-200 border-2 border-white shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                      {currentUser?.avatarUrl ? (
                        <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <UserIcon className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <input 
                      type="text" 
                      placeholder="Share your latest insights..." 
                      onClick={() => setShowCreatePost(true)}
                      readOnly
                      className="bg-slate-50 border border-slate-200 flex-1 rounded-xl px-4 py-2.5 text-sm hover:bg-white hover:border-indigo-400 focus:outline-none focus:border-indigo-500 transition-colors cursor-text text-slate-700" 
                    />
                    <button 
                      onClick={() => setShowCreatePost(true)}
                      className="p-2.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={() => setShowCreatePost(true)}
                      className="p-2.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors"
                    >
                      <LinkIcon className="w-5 h-5" />
                    </button>
                  </div>
                ) : (
                  <div className="mb-6 animate-in fade-in slide-in-from-top-2 duration-200">
                    <CreatePostWidget onSuccess={() => {
                        setShowCreatePost(false);
                        fetchUserPosts(1);
                    }} onCancel={() => setShowCreatePost(false)} />
                  </div>
                )
              )}

              {/* Tab Navigation & Filters */}
              <div className="bg-white rounded-2xl p-2 shadow-sm border border-slate-200 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-1 w-full sm:w-auto">
                  <button
                    onClick={() => onChangeFeedType('posts')}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all ${feedType === 'posts'
                        ? 'bg-slate-900 text-white shadow-sm hover:shadow'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                  >
                    <MessagesSquare className="w-4 h-4" />
                    Posts
                  </button>
                  <button
                    onClick={() => onChangeFeedType('upvoted')}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all ${feedType === 'upvoted'
                        ? 'bg-slate-900 text-white shadow-sm hover:shadow'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                  >
                    <ThumbsUp className="w-4 h-4" />
                    Upvoted
                  </button>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto px-2 sm:px-0">
                  <div className="h-4 w-px bg-slate-200 hidden sm:block mx-1"></div>
                  <div className="flex bg-slate-100 p-1 rounded-lg w-full sm:w-auto">
                    <button
                      onClick={() => onChangeSort('latest')}
                      className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${sort === 'latest' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      New
                    </button>
                    <button
                      onClick={() => onChangeSort('top')}
                      className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${sort === 'top' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      Top
                    </button>
                  </div>

                  {sort === 'top' && (
                    <select
                      value={timeframe}
                      onChange={(e) => onChangeTimeframe(e.target.value)}
                      className="bg-white border text-xs border-slate-200 text-slate-700 font-medium rounded-lg focus:ring-indigo-500 focus:border-indigo-500 py-2 px-2 outline-none shadow-sm transition-colors cursor-pointer"
                    >
                      <option value="all">All Time</option>
                      <option value="1y">1 Year</option>
                      <option value="6m">6 Months</option>
                      <option value="3m">3 Months</option>
                      <option value="1m">1 Month</option>
                      <option value="1w">1 Week</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Feed Content */}
              <div ref={feedTopRef} className="space-y-4">
                {postsLoading ? (
                  <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm flex flex-col items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-4" />
                    <p className="text-slate-500 font-medium text-sm">Loading activity...</p>
                  </div>
                ) : posts.length > 0 ? (
                  <>
                    {posts.map(post => (
                      <div key={post._id || post.id} className="hover:-translate-y-0.5 transition-transform duration-300">
                        <PostCard post={post} onVoteUpdate={handlePostVoteUpdate} />
                      </div>
                    ))}

                    {/* Pagination */}
                    <div className="flex items-center justify-center gap-1.5 mt-8 pb-4 flex-wrap">
                      <button
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage <= 1}
                        className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:hover:bg-white transition-all shadow-sm"
                      >
                        Prev
                      </button>

                      {pageItems.map((item, index) => (
                        item === '...' ? (
                          <span key={`dots-${index}`} className="px-3 text-slate-400 text-sm font-bold">...</span>
                        ) : (
                          <button
                            key={`page-${item}`}
                            onClick={() => goToPage(item)}
                            className={`min-w-10 px-3 py-2 text-sm font-semibold rounded-xl border transition-all shadow-sm ${currentPage === item
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-indigo-200'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                          >
                            {item}
                          </button>
                        )
                      ))}

                      <button
                        onClick={() => goToPage(currentPage + 1)}
                        disabled={currentPage >= (pagination?.pages || 1)}
                        className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:hover:bg-white transition-all shadow-sm"
                      >
                        Next
                      </button>
                    </div>

                    {!postsLoading && (pagination?.pages || 1) > 1 && (
                      <div className="text-center text-xs font-semibold uppercase tracking-wider text-slate-400 mt-2">
                        Page {currentPage} of {pagination.pages}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="bg-white rounded-3xl p-16 text-center border border-slate-200 shadow-sm flex flex-col items-center">
                    <div className="w-20 h-20 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-full flex items-center justify-center mb-5 text-indigo-400 border-8 border-white shadow-sm ring-1 ring-slate-100">
                      <MessagesSquare className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">
                      It's quiet here...
                    </h3>
                    <p className="text-slate-500 text-sm max-w-sm">
                      {profileUser?.fullName || 'This user'} hasn't posted very much yet. Check back later to see what {isOwnProfile ? 'you' : 'they'} have been up to!
                    </p>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* Communities Modal */}
      {showCommunitiesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-md overflow-hidden animate-in slide-in-from-bottom-4 duration-300">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                <Activity className="w-5 h-5 text-indigo-500" />
                Active Communities
              </h3>
              <button
                onClick={() => setShowCommunitiesModal(false)}
                className="p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-600 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
              {currentComms.map((community) => (
                <CommunityCard key={community._id} community={community} />
              ))}

              {currentComms.length === 0 && (
                <div className="py-8 text-center text-slate-500 text-sm">
                  No communities found.
                </div>
              )}
            </div>

            {/* Pagination */}
            {commTotalPages > 1 && (
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
                <button
                  onClick={() => setCommPage(p => Math.max(1, p - 1))}
                  disabled={commPage === 1}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition-colors flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="text-sm font-semibold text-slate-600">
                  {commPage} / {commTotalPages}
                </span>
                <button
                  onClick={() => setCommPage(p => Math.min(commTotalPages, p + 1))}
                  disabled={commPage === commTotalPages}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition-colors flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * CommunityCard Component
 */
function CommunityCard({ community }) {
  const navigate = useNavigate();

  return (
    <button
      onClick={() => navigate(`/forum/community/${community.slug}`)}
      className="flex items-center gap-3 w-full p-2.5 bg-white hover:bg-indigo-50/50 border border-transparent hover:border-indigo-100 rounded-2xl transition-all duration-200 group text-left"
    >
      {community.avatar ? (
        <img
          src={community.avatar}
          alt={community.name}
          className="w-10 h-10 rounded-xl object-cover shadow-sm bg-slate-100"
        />
      ) : (
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-sm flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
          {community.name?.[0]?.toUpperCase()}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <h4 className="font-semibold text-slate-800 text-sm group-hover:text-indigo-700 transition-colors truncate">
          {community.name}
        </h4>
        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
          <Activity className="w-3 h-3 text-emerald-500" />
          <span className="font-medium text-slate-600">Joined</span>
        </div>
      </div>
      <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-indigo-100 group-hover:text-indigo-600 transition-colors">
        <svg className="w-4 h-4 translate-x-px" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
      </div>
    </button>
  );
}
