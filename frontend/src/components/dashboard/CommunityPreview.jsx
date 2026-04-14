import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowBigUp, AtSign, MessageSquare, Megaphone } from 'lucide-react';
import { fetchCommunityActivity } from '../../store/slices/communityActivitySlice';

const CommunityPreview = () => {
  const [activeView, setActiveView] = useState('all');
  const dispatch = useDispatch();
  const {
    joinedCommunities,
    latestPosts,
    recentInteractions,
    unreadInteractions,
    loading,
  } = useSelector((state) => state.communityActivity);

  useEffect(() => {
    dispatch(fetchCommunityActivity({ force: true }));
  }, [dispatch]);

  const interactionCards = useMemo(
    () =>
      recentInteractions.slice(0, 4).map((notification) => {
        const sender = notification.senderId?.fullName || notification.senderId?.username || 'Someone';
        const message = notification.message || 'interacted with your post';
        const postId = notification.postId?.id || notification.postId?._id || notification.postId;
        const type = notification.type || 'LIKE';
        const typeConfig = {
          LIKE: {
            icon: ArrowBigUp,
            badge: 'Upvote',
            accent: 'text-emerald-700 bg-emerald-50 border-emerald-100',
          },
          REPLY: {
            icon: MessageSquare,
            badge: 'Comment',
            accent: 'text-blue-700 bg-blue-50 border-blue-100',
          },
          MENTION: {
            icon: AtSign,
            badge: 'Mention',
            accent: 'text-violet-700 bg-violet-50 border-violet-100',
          },
        };
        const ui = typeConfig[type] || typeConfig.LIKE;
        return {
          key: notification.id || notification._id,
          title: `${sender} ${message}`,
          subtitle: 'Your activity',
          href: postId ? `/forum/post/${postId}` : '/notifications',
          icon: ui.icon,
          badge: ui.badge,
          accent: ui.accent,
        };
      }),
    [recentInteractions]
  );

  const postCards = useMemo(
    () =>
      latestPosts.slice(0, 4).map((post) => {
        const community = post.communityId || {};
        const postId = post.id || post._id;
        const postTitle = post.title || post.content || 'New community update';
        const upvoteCount = Array.isArray(post.upvotes) ? post.upvotes.length : Number(post.upvoteCount || 0);
        const commentCount = Number(post.commentCount || 0);
        return {
          key: postId,
          title: postTitle,
          subtitle: `n/${community.name || 'community'} · community post`,
          href: `/forum/post/${postId}`,
          icon: Megaphone,
          badge: `${upvoteCount} upvotes · ${commentCount} comments`,
          accent: 'text-indigo-700 bg-indigo-50 border-indigo-100',
        };
      }),
    [latestPosts]
  );

  const visibleCards = useMemo(() => {
    if (activeView === 'notifications') return interactionCards.slice(0, 2);
    if (activeView === 'communities') return postCards.slice(0, 2);

    const merged = [...interactionCards.slice(0, 2)];
    if (merged.length < 2) {
      merged.push(...postCards.slice(0, 2 - merged.length));
    }
    return merged.slice(0, 2);
  }, [activeView, interactionCards, postCards]);

  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-white to-slate-50/70 rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
      <div className="absolute -top-16 -right-16 w-44 h-44 bg-indigo-100/50 blur-3xl rounded-full pointer-events-none z-0" />
      <div className="absolute -bottom-20 -left-14 w-40 h-40 bg-violet-100/40 blur-3xl rounded-full pointer-events-none" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <p className="text-[11px] uppercase tracking-[0.25em] text-slate-500 font-bold">Community</p>
          <h4 className="text-lg font-semibold text-slate-900 tracking-tight">Your Forum Pulse</h4>
          <p className="text-xs text-slate-500 whitespace-nowrap">Live social signals from your learning communities.</p>
        </div>
        <span className="relative z-10 text-xs font-semibold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-sm whitespace-nowrap">
          {joinedCommunities.length} joined · {unreadInteractions} unread
        </span>
      </div>

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {joinedCommunities.slice(0, 2).map((community) => (
            <Link
              key={community.id || community._id}
              to={`/forum/community/${community.slug || community.id || community._id}`}
              className="px-2.5 py-1 rounded-full bg-white text-slate-700 text-[11px] font-semibold border border-slate-200 hover:border-indigo-200 hover:text-indigo-700 hover:bg-indigo-50/70 transition-colors truncate max-w-[130px]"
            >
              n/{community.name}
            </Link>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
          {[
            { id: 'all', label: 'All' },
            { id: 'notifications', label: 'Alerts' },
            { id: 'communities', label: 'Posts' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveView(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                activeView === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative space-y-3">
        {loading ? (
          <>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 animate-pulse h-16" />
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 animate-pulse h-16" />
          </>
        ) : visibleCards.length > 0 ? (
          <>
            {visibleCards.map((card) => {
              return (
                <Link
                  key={card.key}
                  to={card.href}
                  className="group block p-3.5 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 transition-all hover:shadow-md hover:-translate-y-0.5"
                >
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 w-9 h-9 rounded-xl border flex items-center justify-center ${card.accent}`}>
                      <card.icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-800 line-clamp-1 group-hover:text-slate-900">{card.title}</p>
                      <p className="text-sm text-slate-500">{card.subtitle}</p>
                      <span className={`inline-flex mt-2 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${card.accent}`}>
                        {card.badge}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </>
        ) : (
          <div className="p-5 rounded-2xl bg-white border border-dashed border-slate-300">
            <p className="text-sm font-semibold text-slate-800">No community activity yet</p>
            <p className="text-sm text-slate-500 mt-1">Join communities to personalize your feed.</p>
          </div>
        )}
      </div>

      <div className="relative pt-1">
        <Link
          to="/forum"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 hover:text-indigo-700 transition-colors"
        >
          Visit Forum
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
};

export default CommunityPreview;

