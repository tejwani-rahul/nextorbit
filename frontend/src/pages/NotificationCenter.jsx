import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import DashboardNavbar from '../components/dashboard/DashboardNavbar';
import GlobalHeader from '../components/forum/GlobalHeader';
import {
  Bell, MessageSquare, ThumbsUp, Shield, AtSign, CheckCheck, Loader2,
  Trash2, Inbox, ArrowLeft,
} from 'lucide-react';
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  deleteAllNotifications,
  optimisticMarkRead,
  optimisticDelete,
} from '../store/slices/notificationSlice';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const typeConfig = {
  REPLY: { icon: MessageSquare, color: 'text-blue-500', bg: 'bg-blue-50', label: 'Replies' },
  LIKE: { icon: ThumbsUp, color: 'text-emerald-500', bg: 'bg-emerald-50', label: 'Likes' },
  MENTION: { icon: AtSign, color: 'text-indigo-500', bg: 'bg-indigo-50', label: 'Mentions' },
  MOD_ACTION: { icon: Shield, color: 'text-amber-500', bg: 'bg-amber-50', label: 'Moderation' },
};

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'REPLY', label: 'Replies' },
  { key: 'LIKE', label: 'Likes' },
  { key: 'MENTION', label: 'Mentions' },
];

function timeAgo(dateStr) {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function NotificationCenter() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [activeTab, setActiveTab] = useState('all');
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const { items: notifications, unreadCount, loading, pagination, lastFetchedAt } = useSelector(
    (state) => state.notifications
  );

  // Fetch only if store is empty and we've never fetched before
  useEffect(() => {
    if (notifications.length === 0 && !lastFetchedAt) {
      dispatch(fetchNotifications({ page: 1, limit: 50, force: true }));
    }
  }, [dispatch, notifications.length, lastFetchedAt]);

  // Load more
  const handleLoadMore = useCallback(() => {
    if (pagination.page < pagination.pages) {
      dispatch(fetchNotifications({ page: pagination.page + 1, limit: 50 }));
    }
  }, [dispatch, pagination]);

  // Filter by active tab
  const filteredNotifications = notifications.filter((n) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'unread') return !n.read;
    return n.type === activeTab;
  });

  // Group by date for visual hierarchy
  const groupedNotifications = {};
  filteredNotifications.forEach((n) => {
    const dateKey = formatDate(n.createdAt);
    if (!groupedNotifications[dateKey]) groupedNotifications[dateKey] = [];
    groupedNotifications[dateKey].push(n);
  });

  const handleClick = (notif) => {
    const notifId = notif.id || notif._id;
    if (!notif.read) {
      dispatch(optimisticMarkRead(notifId));
      dispatch(markNotificationRead(notifId));
    }
    if (notif.postId) {
      const postId = notif.postId.id || notif.postId._id || notif.postId;
      navigate(`/forum/post/${postId}`);
    }
  };

  const handleDelete = (e, notif) => {
    e.stopPropagation();
    const notifId = notif.id || notif._id;
    dispatch(optimisticDelete(notifId));
    dispatch(deleteNotification(notifId));
  };

  const handleMarkAllRead = () => {
    dispatch(markAllNotificationsRead());
  };

  const handleDeleteAll = () => {
    dispatch(deleteAllNotifications());
    setShowClearConfirm(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50/30 flex flex-col lg:flex-row overflow-x-hidden w-full">
      <DashboardNavbar mobileTitle="Notifications" />

      <main className="flex-1 h-screen relative overflow-y-auto w-full pt-14 lg:pt-0">
        <GlobalHeader />

        {/* Top Bar */}
        <div className="bg-white/80 backdrop-blur-xl border-b border-slate-200/60">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate(-1)}
                className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
                aria-label="Go back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Bell className="w-5 h-5 text-indigo-500" />
                  Notifications
                </h1>
                {unreadCount > 0 && (
                  <p className="text-xs text-slate-500 mt-0.5">{unreadCount} unread</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllRead}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                  id="center-mark-all-read"
                >
                  <CheckCheck className="w-4 h-4" />
                  <span className="hidden sm:inline">Mark all read</span>
                </button>
              )}
              {notifications.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => setShowClearConfirm(!showClearConfirm)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    id="center-clear-all"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Clear all</span>
                  </button>
                  {showClearConfirm && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 p-4 z-50">
                      <p className="text-sm text-slate-700 font-medium mb-3">Delete all notifications?</p>
                      <p className="text-xs text-slate-500 mb-4">This action cannot be undone.</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setShowClearConfirm(false)}
                          className="flex-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg py-2 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleDeleteAll}
                          className="flex-1 text-xs font-semibold text-white bg-red-500 hover:bg-red-600 rounded-lg py-2 transition-colors"
                        >
                          Delete All
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-4">
          <div className="flex gap-1 overflow-x-auto pb-2 scrollbar-hide">
            {TABS.map((tab) => {
              const count =
                tab.key === 'all'
                  ? notifications.length
                  : tab.key === 'unread'
                  ? unreadCount
                  : notifications.filter((n) => n.type === tab.key).length;

              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                    activeTab === tab.key
                      ? 'bg-indigo-500 text-white shadow-md shadow-indigo-200'
                      : 'text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  {tab.label}
                  {count > 0 && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        activeTab === tab.key
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notification List */}
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4">
          {loading && notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-4" />
              <p className="text-sm text-slate-500">Loading notifications...</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                <Inbox className="w-8 h-8 text-slate-300" />
              </div>
              <p className="text-base font-semibold text-slate-700 mb-1">
                {activeTab === 'unread' ? 'All caught up!' : 'No notifications'}
              </p>
              <p className="text-sm text-slate-500">
                {activeTab === 'unread'
                  ? 'You have no unread notifications.'
                  : activeTab === 'all'
                  ? "When someone interacts with your posts, you'll see it here."
                  : `No ${TABS.find((t) => t.key === activeTab)?.label.toLowerCase() || ''} notifications.`}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(groupedNotifications).map(([dateLabel, notifs]) => (
                <div key={dateLabel}>
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">
                    {dateLabel}
                  </h3>
                  <div className="bg-white rounded-2xl border border-slate-200/60 shadow-sm overflow-hidden divide-y divide-slate-100/80">
                    {notifs.map((notif) => {
                      const config = typeConfig[notif.type] || typeConfig.LIKE;
                      const Icon = config.icon;
                      const sender = notif.senderId;
                      const senderName = sender?.fullName || sender?.username || 'Someone';
                      const senderPhoto = sender?.profilePhoto;
                      const actionText = notif.message || _getDefaultActionText(notif.type);

                      return (
                        <div
                          key={notif.id || notif._id}
                          className={`w-full flex items-start gap-3 sm:gap-4 px-4 sm:px-5 py-4 text-left hover:bg-slate-50/80 transition-all group ${
                            !notif.read ? 'bg-indigo-50/30' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleClick(notif)}
                            className="flex-1 min-w-0 flex items-start gap-3 sm:gap-4 text-left"
                          >
                            {/* Avatar */}
                            <div className="relative flex-shrink-0">
                              <img
                                src={
                                  senderPhoto ||
                                  `https://ui-avatars.com/api/?name=${senderName}&size=44&background=6366f1&color=fff`
                                }
                                alt={senderName}
                                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover ring-2 ring-white"
                              />
                              <div
                                className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full ${config.bg} flex items-center justify-center ring-2 ring-white`}
                              >
                                <Icon className={`w-2.5 h-2.5 ${config.color}`} />
                              </div>
                            </div>

                            {/* Content */}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-slate-800 leading-snug">
                                <span className="font-semibold">{senderName}</span>{' '}
                                {actionText}
                              </p>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-xs text-slate-400">
                                  {timeAgo(notif.createdAt)}
                                </span>
                                {notif.aggregateCount > 1 && (
                                  <span className="text-[10px] font-bold text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded-full">
                                    +{notif.aggregateCount - 1} more
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {/* Actions */}
                          <div className="flex items-center gap-1.5 flex-shrink-0 mt-1">
                            <button
                              type="button"
                              onClick={(e) => handleDelete(e, notif)}
                              className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                              title="Delete notification"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            {!notif.read && (
                              <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 flex-shrink-0" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Load More */}
              {pagination.page < pagination.pages && (
                <div className="flex justify-center pt-2 pb-4">
                  <button
                    onClick={handleLoadMore}
                    disabled={loading}
                    className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      'Load more'
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function _getDefaultActionText(type) {
  switch (type) {
    case 'REPLY': return 'commented on your post';
    case 'LIKE': return 'upvoted your post';
    case 'MENTION': return 'mentioned you in a comment';
    case 'MOD_ACTION': return 'took a moderation action';
    default: return 'sent you a notification';
  }
}
