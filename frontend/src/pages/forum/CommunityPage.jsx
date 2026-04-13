import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchCommunityBySlug,
  fetchCommunityPosts,
  followCommunity,
  resetCommunityPostsView,
  unfollowCommunity,
} from '../../store/slices/communitySlice';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import ForumMobileActions, { ForumMobileSearchBar } from '../../components/forum/ForumMobileActions';
import PostCard from '../../components/forum/PostCard';
import CreatePostWidget from '../../components/forum/CreatePostWidget';
import CreateCommunityModal from '../../components/forum/CreateCommunityModal';
import { Loader2, Users, Shield, Settings } from 'lucide-react';

export default function CommunityPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const {
    currentCommunity: community,
    currentCommunityLoading,
    communityPosts: posts,
    communityPostsPagination: pagination,
    postsLoading,
  } = useSelector((state) => state.community);
  const currentUser = useSelector((state) => state.auth.user);

  const [hasRequestedCommunity, setHasRequestedCommunity] = useState(false);
  const [page, setPage] = useState(1);
  const [activeSort, setActiveSort] = useState('latest');
  const [timeframe, setTimeframe] = useState('all');
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showUnjoinConfirm, setShowUnjoinConfirm] = useState(false);

  useEffect(() => {
    if (!slug) return;

    setHasRequestedCommunity(true);
    setPage(1);
    setTimeframe('all');
    setShowCreatePost(false);
    dispatch(resetCommunityPostsView());
    dispatch(fetchCommunityBySlug(slug));
  }, [dispatch, slug]);

  const communityId = community?.id || community?._id;

  useEffect(() => {
    if (!communityId) return;

    dispatch(
      fetchCommunityPosts({
        communityId,
        page,
        limit: 10,
        sort: activeSort,
        timeframe,
      })
    );
  }, [dispatch, communityId, page, activeSort, timeframe]);

  const refreshCommunityPosts = () => {
    if (!communityId) return;
    dispatch(
      fetchCommunityPosts({
        communityId,
        page,
        limit: 10,
        sort: activeSort,
        timeframe,
        forceRefresh: true,
      })
    );
  };

  const handleFollowToggle = () => {
    if (!community) return;
    const communityId = community.id || community._id;
    if (community.isFollowing) {
      setShowUnjoinConfirm(true);
    } else {
      dispatch(followCommunity(communityId));
    }
  };

  const confirmUnjoin = () => {
    if (!community) return;
    const communityId = community.id || community._id;
    dispatch(unfollowCommunity(communityId));
    setShowUnjoinConfirm(false);
  };

  const isCreator = currentUser && community?.creatorId?.clerkUserId === currentUser.clerkUserId;
  const communityBannerUrl = community?.banner?.url || '';

return (
    <>
      <div className="min-h-screen bg-[#F0F2F5] flex flex-col lg:flex-row font-sans">
        <DashboardNavbar 
          mobileCenterContent={<ForumMobileSearchBar />}
          mobileActions={<ForumMobileActions />}
        />
        <main className="flex-1 h-screen relative scroll-smooth w-full overflow-x-hidden pt-14 lg:pt-0">
          <GlobalHeader />

          {(currentCommunityLoading || !hasRequestedCommunity) && !community ? (
            <div className="flex justify-center py-32">
              <Loader2 className="w-12 h-12 animate-spin text-indigo-500" />
            </div>
          ) : community ? (
            <>
              {/* Ultra-Wide Forum Banner */}
              <div className="w-full bg-white border-b border-slate-200 shadow-sm relative z-10">
                {/* Cover Image Area */}
                <div className="w-full h-44 sm:h-56 bg-slate-900 relative block"> 
                  {communityBannerUrl ? (
                    <img
                      src={communityBannerUrl}
                      alt={`${community.name} banner`}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-black/25 mix-blend-multiply" />
                  {/* Subtle pattern overlay */}
                  <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')]" />
                </div>

                {/* Banner Content Layout */}
                <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
                  <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 relative -mt-10 sm:-mt-12 pb-6">
                    {/* Community Icon */}
                    <div className="flex-shrink-0 relative group z-20">
                      <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl border-[5px] border-white bg-white shadow-md flex items-center justify-center text-indigo-600 font-black text-4xl overflow-hidden group-hover:-translate-y-1 transition-transform duration-300">
                      {community.avatar?.url ? (
                          <img src={community.avatar.url} alt={community.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-indigo-50 to-blue-50 flex items-center justify-center">
                            {community.name?.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Community Meta & Actions */}
                    <div className="flex-1 flex flex-col justify-end pt-2 sm:pt-14 z-20">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                            {community.name}
                            <Shield className="w-5 h-5 text-emerald-500" />
                          </h1>
                          <p className="text-[15px] font-medium text-slate-500 mt-0.5">n/{community.name}</p>
                        </div>

                        <div className="flex items-center gap-3 self-start sm:self-auto">
                          {isCreator && (
                            <button
                              onClick={() => setShowEditModal(true)}
                              className="px-4 py-2 bg-slate-100 border border-slate-200/80 text-slate-700 hover:bg-slate-200 font-semibold rounded-full transition-colors flex items-center gap-2"
                              title="Edit Community Settings"
                            >
                              <Settings className="w-4 h-4" />
                              <span className="hidden sm:inline text-sm">Manage</span>
                            </button>
                          )}
                          <button
                            onClick={handleFollowToggle}
                            className={`px-6 py-2 font-bold rounded-full text-[15px] transition-all shadow-sm ${
                              community.isFollowing
                                ? 'bg-white text-slate-700 border hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50 border-slate-300'
                                : 'bg-blue-600 text-white hover:bg-blue-700 border border-blue-700'
                            }`}
                          >
                            {community.isFollowing ? 'Leave' : 'Join'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Forum Standard 2-Column Layout */}
              <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-6">
                
                {/* Left Column: Feed */}
                <div className="flex-1 w-full min-w-0">
                  {/* Create Post (auto-locked to this community) */}
                  {community.isFollowing && (
                    <div className="mb-6">
                      {showCreatePost ? (
                        <div className="animate-in fade-in slide-in-from-top-4 duration-300">
                          <CreatePostWidget
                            lockedCommunityId={community.id || community._id}
                            lockedCommunityName={community.name}
                            onSuccess={() => {
                              setShowCreatePost(false);
                              refreshCommunityPosts();
                            }}
                            onCancel={() => setShowCreatePost(false)}
                          />
                        </div>
                      ) : (
                        <div
                          onClick={() => setShowCreatePost(true)}
                          className="bg-white rounded-xl shadow-sm border border-slate-200 flex items-center gap-3 p-3 hover:border-slate-300 transition-colors cursor-text group"
                        >
                          <img
                            src={currentUser?.profilePhoto || `https://ui-avatars.com/api/?name=${currentUser?.fullName || 'User'}`}
                            alt="Profile"
                            className="w-10 h-10 rounded-full object-cover border border-slate-100 bg-slate-50"
                          />
                          <div className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 text-[15px] text-slate-500 font-medium transition-colors">
                            Create Post in n/{community.name}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Filters */}
                  <div className="bg-white rounded-2xl p-2 shadow-sm border border-slate-200 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2 w-full sm:w-auto px-2 sm:px-0">
                      <div className="flex bg-slate-100 p-1 rounded-lg w-full sm:w-auto">
                        <button
                          onClick={() => { setActiveSort('latest'); setPage(1); }}
                          className={`flex-1 sm:flex-none px-6 py-1.5 text-sm font-semibold rounded-md transition-colors ${activeSort === 'latest' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          New
                        </button>
                        <button
                          onClick={() => { setActiveSort('top'); setPage(1); }}
                          className={`flex-1 sm:flex-none px-6 py-1.5 text-sm font-semibold rounded-md transition-colors ${activeSort === 'top' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                          Top
                        </button>
                      </div>
                        {activeSort === 'top' && (
                          <select
                            value={timeframe}
                            onChange={(e) => { setTimeframe(e.target.value); setPage(1); }}
                            className="bg-white border text-sm border-slate-200 text-slate-700 font-medium rounded-lg focus:ring-indigo-500 focus:border-indigo-500 py-1.5 px-3 outline-none shadow-sm transition-colors cursor-pointer ml-0 sm:ml-2"
                          >
                            <option value="all">All Time</option>
                            <option value="1y">1 Year</option>
                            <option value="6m">6 Mos</option>
                            <option value="3m">3 Mos</option>
                            <option value="1m">1 Mo</option>
                            <option value="1w">1 Week</option>
                          </select>
                        )}
                      </div>
                    </div>

                    {/* Community Posts Feed */}
                    <div className="flex flex-col gap-4">
                      {postsLoading ? (
                        <>
                          <PostSkeleton />
                          <PostSkeleton />
                          <PostSkeleton />
                        </>
                      ) : posts.length > 0 ? (
                        <>
                          {posts.map(post => (
                            <div key={post.id || post._id}>
                               <PostCard post={post} communityCreatorId={community?.creatorId?.clerkUserId} />
                            </div>
                          ))}

                        {pagination.pages > 1 && (
                          <div className="flex items-center justify-center gap-2 mt-4 pb-8">
                            <button
                              onClick={() => setPage(p => Math.max(1, p - 1))}
                              disabled={page <= 1}
                              className="px-4 py-2 text-sm font-bold rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                              Prev
                            </button>
                            <span className="text-sm font-semibold text-slate-600 bg-slate-100 px-4 py-2 rounded-full border border-slate-200">
                              {page} / {pagination.pages}
                            </span>
                            <button
                              onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
                              disabled={page >= pagination.pages}
                              className="px-4 py-2 text-sm font-bold rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                              Next
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm mt-2">
                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100">
                          <Users className="w-8 h-8 text-slate-400" />
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 mb-1">No posts yet</h3>
                        <p className="text-slate-500 text-sm font-medium">Be the first to start a discussion in n/{community.name}.</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Community Sidebar Frame */}
                <div className="w-full lg:w-80 flex-shrink-0 flex flex-col gap-4">
                  
                  {/* About Widget */}
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 text-xs font-bold text-slate-500 uppercase tracking-wider px-4 py-3 border-b border-slate-200">
                      About Community
                    </div>
                    <div className="p-4">
                      {community.description ? (
                        <p className="text-[14px] text-slate-800 leading-relaxed mb-4 font-medium">
                          {community.description}
                        </p>
                      ) : (
                        <p className="text-[14px] text-slate-500 italic mb-4">
                          Welcome to {community.name}. No description provided yet.
                        </p>
                      )}
                      
                      <div className="flex items-center gap-4 py-4 border-t border-slate-100">
                        <div className="flex-1 text-center">
                          <p className="text-xl font-bold text-slate-900">{community.memberCount || 0}</p>
                          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Members</p>
                        </div>
                        <div className="w-px h-8 bg-slate-200"></div>
                        <div className="flex-1 text-center">
                          <p className="text-xl font-bold text-slate-900">{posts.length || 0}</p>
                          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Posts</p>
                        </div>
                      </div>

                      {isCreator && (
                        <div className="mt-2 pt-3 border-t border-slate-100">
                           <div className="flex items-center justify-center gap-2 text-indigo-600 bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-100 text-sm font-bold">
                             <Shield className="w-4 h-4" />
                             You are an Admin
                           </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rules Widget (Example placeholder for structural spacing) */}
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 text-xs font-bold text-slate-500 uppercase tracking-wider px-4 py-3 border-b border-slate-200">
                      Community Rules
                    </div>
                    <div className="p-4 text-sm text-slate-700 font-medium flex flex-col gap-3">
                      <div className="flex gap-2">
                        <span className="font-bold text-slate-400">1.</span>
                        <p>Be respectful and kind to others.</p>
                      </div>
                      <div className="flex gap-2">
                        <span className="font-bold text-slate-400">2.</span>
                        <p>Stay on topic related to n/{community.name}.</p>
                      </div>
                      <div className="flex gap-2">
                        <span className="font-bold text-slate-400">3.</span>
                        <p>No spam or self-promotion.</p>
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            </>
          ) : (
            <div className="max-w-3xl mx-auto pt-10">
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-200 shadow-sm">
                <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-5 border border-rose-100">
                  <Shield className="w-10 h-10 text-rose-300" />
                </div>
                <h3 className="text-xl font-extrabold text-slate-800 mb-2">Community Not Found</h3>
                <p className="text-slate-500 text-[15px] font-medium">This community may have been deleted, or the URL is incorrect.</p>
              </div>
            </div>
          )}
        </main>
      </div>

      {showEditModal && community && (
        <CreateCommunityModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          community={community}
          onUpdated={(newSlug) => {
            if (newSlug && newSlug !== slug) {
              navigate(`/forum/community/${newSlug}`);
            } else {
              dispatch(fetchCommunityBySlug(slug));
            }
          }}
        />
      )}

      {/* Unjoin Confirmation Modal */}
      {showUnjoinConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6">
              <h2 className="text-xl font-bold text-slate-800 mb-2">Leave Community?</h2>
              <p className="text-slate-600 mb-6 font-medium">
                Are you sure you want to leave {community?.name}? You will no longer see updates from this community in your feed.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowUnjoinConfirm(false)}
                  className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-lg transition-colors border border-transparent"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmUnjoin}
                  className="px-4 py-2 bg-rose-600 text-white font-bold hover:bg-rose-700 rounded-lg transition-colors"
                >
                  Leave
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PostSkeleton() {
  return (
    <div className="bg-white rounded-md border border-slate-200 p-4 mb-3 sm:mb-4 animate-pulse">
      {/* Top Meta Area */}
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-full bg-slate-200"></div>
        <div className="flex flex-col gap-1.5 flex-1">
          <div className="h-3 bg-slate-200 rounded w-1/4"></div>
          <div className="h-2 bg-slate-100 rounded w-1/5"></div>
        </div>
      </div>
      
      {/* Title & Body */}
      <div className="mt-2 space-y-2">
        <div className="h-5 bg-slate-200 rounded w-3/4 mb-3"></div>
        <div className="h-3 bg-slate-100 rounded w-full"></div>
        <div className="h-3 bg-slate-100 rounded w-full"></div>
        <div className="h-3 bg-slate-100 rounded w-5/6"></div>
      </div>
      
      {/* Footer / Actions */}
      <div className="flex gap-4 mt-6">
        <div className="h-8 bg-slate-100 rounded w-20"></div>
        <div className="h-8 bg-slate-100 rounded w-24"></div>
      </div>
    </div>
  );
}
