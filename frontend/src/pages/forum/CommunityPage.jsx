import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchCommunityBySlug, followCommunity, unfollowCommunity } from '../../store/slices/communitySlice';
import api from '../../api/axios';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import PostCard from '../../components/forum/PostCard';
import CreatePostWidget from '../../components/forum/CreatePostWidget';
import EditCommunityModal from '../../components/forum/EditCommunityModal';
import { Loader2, Users, Shield, Settings } from 'lucide-react';

export default function CommunityPage() {
  const { slug } = useParams();
  const dispatch = useDispatch();
  const { currentCommunity: community, loading } = useSelector((state) => state.community);
  const currentUser = useSelector((state) => state.auth.user);

  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  useEffect(() => {
    if (slug) dispatch(fetchCommunityBySlug(slug));
  }, [dispatch, slug]);

  // Fetch posts once community is loaded (need _id for posts API)
  const communityId = community?.id || community?._id;
  useEffect(() => {
    if (communityId) fetchCommunityPosts();
  }, [communityId, page]);

  const fetchCommunityPosts = async () => {
    setPostsLoading(true);
    try {
      const res = await api.get(`/posts/community/${communityId}?page=${page}&limit=10`);
      setPosts(res.data.data);
      setPagination(res.data.pagination);
    } catch (err) {
      console.error('Failed to fetch community posts:', err);
    } finally {
      setPostsLoading(false);
    }
  };

  const handleFollowToggle = () => {
    if (!community) return;
    const communityId = community.id || community._id;
    if (community.isFollowing) {
      dispatch(unfollowCommunity(communityId));
    } else {
      dispatch(followCommunity(communityId));
    }
  };

  const isCreator = currentUser && community?.creatorId?.clerkUserId === currentUser.clerkUserId;

  return (
    <>
      <div className="min-h-screen bg-[#DAE0E6] flex flex-col lg:flex-row">
        <DashboardNavbar mobileTitle="Community" />
        <main className="flex-1 h-screen relative scroll-smooth selection:bg-indigo-100 selection:text-indigo-900 w-full">
          <GlobalHeader />
          <div className="max-w-3xl mx-auto pt-6 px-4 sm:px-6 pb-20 lg:pb-8">
            {loading && !community ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
              </div>
            ) : community ? (
              <>
                {/* Community Header */}
                <div className="bg-white rounded-xl mb-6 shadow-sm border border-slate-200 overflow-hidden">
                  <div className="w-full h-32 sm:h-44 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 relative">
                    <div className="absolute inset-0 bg-black/10" />
                  </div>

                  <div className="px-6 pb-6 relative">
                    <div className="flex justify-between items-end -mt-10 sm:-mt-14 mb-4">
                      <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-full border-4 border-white bg-indigo-100 shadow-md flex items-center justify-center text-indigo-600 font-bold text-2xl sm:text-4xl relative z-10 overflow-hidden">
                        {community.avatar?.url ? (
                          <img src={community.avatar.url} alt={community.name} className="w-full h-full object-cover" />
                        ) : (
                          community.name?.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {isCreator && (
                          <button
                            onClick={() => setShowEditModal(true)}
                            className="p-2 bg-white border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 rounded-full transition-colors shadow-sm"
                            title="Edit Community"
                          >
                            <Settings className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={handleFollowToggle}
                          className={`px-5 py-2 font-semibold rounded-full text-sm transition-colors ${
                            community.isFollowing
                              ? 'bg-slate-200 text-slate-700 hover:bg-red-50 hover:text-red-600'
                              : 'bg-indigo-600 text-white hover:bg-indigo-700'
                          }`}
                        >
                          {community.isFollowing ? 'Joined' : 'Join'}
                        </button>
                      </div>
                    </div>

                    <h1 className="text-2xl font-bold text-slate-900 leading-tight">
                      n/{community.name}
                    </h1>
                    {community.description && (
                      <p className="mt-2 text-slate-600 text-sm max-w-2xl">{community.description}</p>
                    )}

                    <div className="flex items-center gap-6 mt-4 text-sm text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-4 h-4" />
                        <span className="font-bold text-slate-900">{community.memberCount || 0}</span>
                        <span>Members</span>
                      </div>
                      {isCreator && (
                        <div className="flex items-center gap-1.5 text-indigo-600">
                          <Shield className="w-4 h-4" />
                          <span className="font-semibold text-xs">Creator</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Create Post (auto-locked to this community) */}
                {community.isFollowing && (
                  <div className="mb-4">
                    {showCreatePost ? (
                      <CreatePostWidget
                        lockedCommunityId={community.id || community._id}
                        lockedCommunityName={community.name}
                        onSuccess={() => {
                          setShowCreatePost(false);
                          fetchCommunityPosts();
                        }}
                        onCancel={() => setShowCreatePost(false)}
                      />
                    ) : (
                      <div
                        onClick={() => setShowCreatePost(true)}
                        className="bg-white rounded-md shadow-sm border border-slate-300 p-3 flex items-center gap-3 cursor-text hover:border-slate-400 transition-colors"
                      >
                        <img
                          src={currentUser?.profilePhoto || `https://ui-avatars.com/api/?name=${currentUser?.fullName || 'User'}`}
                          alt="Profile"
                          className="w-9 h-9 rounded-full object-cover border border-slate-200"
                        />
                        <div className="flex-1 bg-slate-50 border border-slate-200 rounded-full px-4 py-2 text-sm text-slate-400">
                          Create a post in n/{community.name}...
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Community Posts Feed */}
                {postsLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                  </div>
                ) : posts.length > 0 ? (
                  <div>
                    {posts.map(post => (
                      <PostCard key={post.id || post._id} post={post} communityCreatorId={community?.creatorId?.clerkUserId} />
                    ))}

                    {pagination.pages > 1 && (
                      <div className="flex items-center justify-center gap-2 mt-4 pb-4">
                        <button
                          onClick={() => setPage(p => Math.max(1, p - 1))}
                          disabled={page <= 1}
                          className="px-3 py-1.5 text-sm rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Prev
                        </button>
                        <span className="text-sm text-slate-600">
                          Page {page} of {pagination.pages}
                        </span>
                        <button
                          onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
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
                    <Users className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-slate-800 mb-2">No posts yet</h3>
                    <p className="text-slate-500 text-sm">Be the first to post in this community!</p>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-sm">
                <h3 className="text-lg font-bold text-slate-800 mb-2">Community Not Found</h3>
                <p className="text-slate-500 text-sm">This community may have been deleted.</p>
              </div>
            )}
          </div>
        </main>
      </div>

      {showEditModal && community && (
        <EditCommunityModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          community={community}
          onUpdated={() => {
            dispatch(fetchCommunityBySlug(slug));
          }}
        />
      )}
    </>
  );
}
