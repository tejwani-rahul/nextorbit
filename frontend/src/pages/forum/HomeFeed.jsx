import React, { useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { fetchPosts, setFeedScrollPosition } from '../../store/slices/forumSlice';
import { fetchCommunities, createCommunity, followCommunity, unfollowCommunity } from '../../store/slices/communitySlice';
import PostCard from '../../components/forum/PostCard';
import CreatePostWidget from '../../components/forum/CreatePostWidget';
import DashboardNavbar from '../../components/dashboard/DashboardNavbar';
import GlobalHeader from '../../components/forum/GlobalHeader';
import { Loader2, MessagesSquare, Image as ImageIcon, Link as LinkIcon } from 'lucide-react';

export default function HomeFeed() {
  const dispatch = useDispatch();
  const { posts, loading, pagination, feedScrollPosition } = useSelector((state) => state.forum);
  const [showCreatePost, setShowCreatePost] = useState(false);
  const scrollContainerRef = useRef(null);
  const loadMoreSentinelRef = useRef(null);
  const currentScrollPos = useRef(feedScrollPosition);
  const hasMorePosts = pagination.page < pagination.pages;
  const isInitialLoading = loading && posts.length === 0;
  const isLoadingMore = loading && posts.length > 0;

  useEffect(() => {
    if (posts.length === 0) {
      dispatch(fetchPosts({ page: 1, sort: 'latest' }));
    }

    // Restore scroll once on mount for back-navigation UX.
    if (feedScrollPosition > 0) {
      window.scrollTo(0, feedScrollPosition);
    }

    // Save scroll on unmount
    return () => {
      dispatch(setFeedScrollPosition(currentScrollPos.current));
    };
  }, [dispatch]);

  useEffect(() => {
    // Keep local scroll ref in sync when store value changes externally.
    currentScrollPos.current = feedScrollPosition;
  }, [feedScrollPosition]);

  const handleScroll = (e) => {
    // Only track position locally to avoid Redux dispatch spam
    currentScrollPos.current = e.target.scrollTop || window.scrollY || document.documentElement.scrollTop;
  };

  useEffect(() => {
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMorePosts) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const firstEntry = entries[0];
        if (firstEntry.isIntersecting && !loading && hasMorePosts) {
          dispatch(fetchPosts({ page: pagination.page + 1, sort: 'latest' }));
        }
      },
      {
        root: null,
        // Start fetching before the user reaches the exact bottom for smoother UX
        rootMargin: '320px 0px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [dispatch, hasMorePosts, loading, pagination.page]);

  return (
    <div className="min-h-screen bg-[#DAE0E6] flex flex-col lg:flex-row overflow-x-hidden w-full">
      <DashboardNavbar mobileTitle="Community Forum" />
      <main 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 h-screen relative scroll-smooth selection:bg-indigo-100 selection:text-indigo-900 w-full"
      >
        <GlobalHeader />
        <div className="max-w-7xl mx-auto pt-6 px-4 sm:px-6 pb-24 lg:pb-12 flex flex-col lg:flex-row gap-6">
          
          {/* Main Feed Column */}
          <div className="flex-1 w-full min-w-0">
            {/* Create Post Input Bar (Reddit Style) */}
            {!showCreatePost ? (
              <div className="bg-white border border-slate-300 rounded-md p-2 flex items-center gap-2 mb-4 shadow-sm">
                <div className="w-9 h-9 rounded-full bg-slate-200 border border-slate-300 flex-shrink-0 flex items-center justify-center overflow-hidden">
                  <MessagesSquare className="w-5 h-5 text-slate-400" />
                </div>
                <input 
                  type="text" 
                  placeholder="Create Post" 
                  onClick={() => setShowCreatePost(true)}
                  readOnly
                  className="bg-slate-50 border border-slate-200 flex-1 rounded-md px-4 py-2 text-sm hover:bg-white hover:border-indigo-400 focus:outline-none focus:border-indigo-500 transition-colors cursor-text text-slate-700" 
                />
                <button 
                  onClick={() => setShowCreatePost(true)}
                  className="p-2 text-slate-400 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => setShowCreatePost(true)}
                  className="p-2 text-slate-400 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <LinkIcon className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="mb-4 animate-in fade-in slide-in-from-top-2 duration-200">
                <CreatePostWidget onSuccess={() => setShowCreatePost(false)} onCancel={() => setShowCreatePost(false)} />
              </div>
            )}

            {/* Simulated Sorting Bar */}
            <div className="bg-white border border-slate-300 rounded-md p-2 flex gap-2 mb-4 shadow-sm items-center overflow-x-auto hide-scrollbar sm:overflow-visible">
               <button className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-indigo-600 font-bold text-sm rounded-full">
                 Hot
               </button>
               <button className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 hover:bg-slate-100 text-slate-500 font-bold text-sm rounded-full transition-colors">
                 New
               </button>
               <button className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 hover:bg-slate-100 text-slate-500 font-bold text-sm rounded-full transition-colors">
                 Top
               </button>
               <div className="flex-1 min-w-[1rem] sm:min-w-0"></div>
               <button className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200 shadow-sm text-slate-500 rounded-full text-xs font-semibold hover:bg-slate-50">
                 View Cards
               </button>
            </div>

            <div className="space-y-0.5 sm:space-y-3">
              {posts.map((post) => (
                <PostCard key={post._id || post.id} post={post} />
              ))}

              {isInitialLoading && (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                </div>
              )}

              {!loading && posts.length === 0 && (
                <div className="text-center py-16 bg-white rounded-md border border-slate-300 shadow-sm flex flex-col items-center">
                  <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-full mb-4">
                    <MessagesSquare className="w-8 h-8 text-slate-300" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800 mb-1">No posts yet</h3>
                  <p className="text-slate-500 text-sm max-w-[250px]">Be the first to share your thoughts and start the conversation!</p>
                </div>
              )}

              {posts.length > 0 && hasMorePosts && (
                <div className="py-2">
                  <div ref={loadMoreSentinelRef} className="h-1 w-full" aria-hidden="true" />
                </div>
              )}

              {isLoadingMore && (
                <div className="flex justify-center items-center gap-2 py-5 text-slate-500 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                  <span>Loading more posts...</span>
                </div>
              )}

              {!loading && posts.length > 0 && !hasMorePosts && (
                <div className="text-center py-5 text-sm text-slate-500">
                  You've caught up!
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar — Communities (Desktop Only) */}
          <CommunitiesSidebar />
        </div>
      </main>
    </div>
  );
}

function CommunitiesSidebar() {
  const dispatch = useDispatch();
  const { communities, loading: commLoading } = useSelector((state) => state.community);
  const [showCreate, setShowCreate] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newDesc, setNewDesc] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    dispatch(fetchCommunities({ page: 1, limit: 5 }));
  }, [dispatch]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    await dispatch(createCommunity({ name: newName, description: newDesc }));
    setNewName('');
    setNewDesc('');
    setShowCreate(false);
    setCreating(false);
  };

  const handleToggleFollow = (community) => {
    const id = community.id || community._id;
    if (community.isFollowing) {
      dispatch(unfollowCommunity(id));
    } else {
      dispatch(followCommunity(id));
    }
  };

  return (
    <div className="w-full lg:w-[312px] flex-shrink-0 order-first lg:order-last mb-4 lg:mb-0">
      <div className="bg-white border border-slate-300 rounded-md shadow-sm overflow-hidden mb-4">
        <div className="h-10 bg-indigo-600 flex items-center px-3">
          <span className="text-white font-bold text-sm">Communities</span>
        </div>
        <div className="p-3">
          {commLoading && communities.length === 0 ? (
            <div className="flex justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            </div>
          ) : communities.length > 0 ? (
            <div className="space-y-2">
              {communities.map((c) => (
                <div key={c.id || c._id} className="flex items-center gap-2">
                  <Link
                    to={`/forum/community/${c.slug || c.id || c._id}`}
                    className="flex items-center gap-2 flex-1 min-w-0 hover:bg-slate-50 rounded-md p-1.5 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-xs font-bold flex-shrink-0">
                      {c.avatar?.url ? (
                        <img src={c.avatar.url} alt={c.name} className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        c.name?.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">n/{c.name}</p>
                      <p className="text-xs text-slate-500">{c.memberCount || 0} members</p>
                    </div>
                  </Link>
                  <button
                    onClick={() => handleToggleFollow(c)}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full transition-colors flex-shrink-0 ${
                      c.isFollowing
                        ? 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-600'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    {c.isFollowing ? 'Joined' : 'Join'}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 text-center py-3">No communities yet.</p>
          )}

          <button
            onClick={() => setShowCreate(!showCreate)}
            className="w-full mt-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-full transition-colors"
          >
            Create Community
          </button>

          {showCreate && (
            <form onSubmit={handleCreate} className="mt-3 space-y-2 border-t border-slate-100 pt-3">
              <input
                type="text"
                placeholder="Community name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                maxLength={100}
                required
              />
              <textarea
                placeholder="Description (optional)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 resize-none"
                rows={2}
                maxLength={500}
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={creating || !newName.trim()}
                  className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-md disabled:opacity-50 transition-colors"
                >
                  {creating ? 'Creating...' : 'Create'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreate(false); setNewName(''); setNewDesc(''); }}
                  className="px-3 py-1.5 bg-slate-100 text-slate-600 text-sm font-semibold rounded-md hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="hidden lg:block bg-white border border-slate-300 rounded-md shadow-sm p-3">
        <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide mb-3">Community Rules</h2>
        <ol className="text-sm text-slate-700 space-y-3 pl-4 list-decimal marker:font-medium">
          <li>Be respectful to others</li>
          <li>No spam or self-promotion</li>
          <li>Keep content relevant</li>
          <li>Search before posting</li>
        </ol>
      </div>
    </div>
  );
}
