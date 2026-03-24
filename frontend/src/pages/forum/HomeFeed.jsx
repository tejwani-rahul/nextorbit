import React, { useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchPosts, setFeedScrollPosition } from '../../store/slices/forumSlice';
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
    } else {
      // Restore scroll position securely without delay visual jumps where possible
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = feedScrollPosition;
      }
      window.scrollTo(0, feedScrollPosition);
    }
    
    // Save scroll on unmount
    return () => {
      dispatch(setFeedScrollPosition(currentScrollPos.current));
    };
  }, [dispatch, posts.length]); // Intentionally omitting feedScrollPosition so it doesn't re-trigger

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
            <div className="bg-white border border-slate-300 rounded-md p-2 flex gap-2 mb-4 shadow-sm items-center">
               <button className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-indigo-600 font-bold text-sm rounded-full">
                 Hot
               </button>
               <button className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-slate-100 text-slate-500 font-bold text-sm rounded-full transition-colors">
                 New
               </button>
               <button className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-slate-100 text-slate-500 font-bold text-sm rounded-full transition-colors">
                 Top
               </button>
               <div className="flex-1"></div>
               <button className="flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200 shadow-sm text-slate-500 rounded-full text-xs font-semibold hover:bg-slate-50">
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

          {/* Right Sidebar Placeholder (Desktop Only) */}
          <div className="hidden lg:block w-[312px] flex-shrink-0">
            <div className="bg-white border border-slate-300 rounded-md shadow-sm overflow-hidden mb-4">
              <div className="h-10 bg-indigo-600"></div>
              <div className="p-3">
                <h2 className="font-bold text-slate-800 pb-2 border-b border-slate-100 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs">🚀</span>
                  n/Community
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Welcome to the Community Feed! This is a place to share knowledge, ask questions, and connect with peers.
                </p>
                <div className="flex items-center gap-4 mt-4 pt-4 border-t border-slate-100">
                  <div>
                    <div className="font-bold text-slate-800 text-sm">42.5k</div>
                    <div className="text-xs text-slate-500 font-medium">Members</div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-800 text-sm flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-green-500"></span> 12
                    </div>
                    <div className="text-xs text-slate-500 font-medium">Online</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-300 rounded-md shadow-sm p-3">
              <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide mb-3">Community Rules</h2>
              <ol className="text-sm text-slate-700 space-y-3 pl-4 list-decimal marker:font-medium">
                <li>Be respectful to others</li>
                <li>No spam or self-promotion</li>
                <li>Keep content relevant</li>
                <li>Search before posting</li>
              </ol>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
