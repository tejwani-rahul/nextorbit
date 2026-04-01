import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Bell, MessageSquare, ThumbsUp, Shield, AtSign, Check, Loader2, Trash2 } from 'lucide-react';
import {
  fetchNotifications,
  fetchUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  optimisticMarkRead,
  optimisticDelete,
} from '../../store/slices/notificationSlice';

const typeConfig = {
  REPLY: { icon: MessageSquare, color: 'text-blue-500', bg: 'bg-blue-50' },
  LIKE: { icon: ThumbsUp, color: 'text-emerald-500', bg: 'bg-emerald-50' },
  MENTION: { icon: AtSign, color: 'text-indigo-500', bg: 'bg-indigo-50' },
  MOD_ACTION: { icon: Shield, color: 'text-amber-500', bg: 'bg-amber-50' },
};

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

export default function NotificationDropdown() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const dropdownRef = useRef(null);

  const [isOpen, setIsOpen] = React.useState(false);

  const { items: notifications, unreadCount, loading, lastFetchedAt } = useSelector(
    (state) => state.notifications
  );

  // Fetch full list when dropdown opens — only if store is empty (first open ever)
  useEffect(() => {
    if (isOpen && notifications.length === 0 && !lastFetchedAt) {
      dispatch(fetchNotifications({ page: 1, limit: 20, force: true }));
    }
  }, [isOpen, dispatch, notifications.length, lastFetchedAt]);

  // Fetch unread count once on first mount (if never fetched before)
  useEffect(() => {
    dispatch(fetchUnreadCount());  // thunk condition skips if already fresh
  }, [dispatch]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleClick = (notif) => {
    const notifId = notif.id || notif._id;

    // Optimistic mark-as-read + fire API
    if (!notif.read) {
      dispatch(optimisticMarkRead(notifId));
      dispatch(markNotificationRead(notifId));
    }

    setIsOpen(false);

    // Navigate to the post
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

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
        title="Notifications"
        id="notification-bell-button"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-1 ring-2 ring-white animate-pulse">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllRead}
                  className="text-xs text-indigo-600 font-semibold hover:underline flex items-center gap-1"
                  id="mark-all-read-button"
                >
                  <Check className="w-3 h-3" />
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {/* Body */}
          <div className="max-h-[400px] overflow-y-auto">
            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-10 text-center">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notif) => {
                const config = typeConfig[notif.type] || typeConfig.LIKE;
                const Icon = config.icon;
                const sender = notif.senderId;
                const senderName = sender?.fullName || sender?.username || 'Someone';
                const senderPhoto = sender?.profilePhoto;

                // Use the message from the backend (includes aggregation text)
                const actionText = notif.message || _getDefaultActionText(notif.type);

                return (
                  <div
                    key={notif.id || notif._id}
                    className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0 group ${
                      !notif.read ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleClick(notif)}
                      className="flex-1 min-w-0 flex items-start gap-3 text-left"
                    >
                      {/* Sender avatar */}
                      <div className="relative flex-shrink-0">
                        <img
                          src={senderPhoto || `https://ui-avatars.com/api/?name=${senderName}&size=36`}
                          alt={senderName}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full ${config.bg} flex items-center justify-center ring-2 ring-white`}>
                          <Icon className={`w-2.5 h-2.5 ${config.color}`} />
                        </div>
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-800 leading-snug">
                          <span className="font-semibold">{senderName}</span>{' '}{actionText}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-slate-400">{timeAgo(notif.createdAt)}</span>
                          {notif.aggregateCount > 1 && (
                            <span className="text-[10px] font-bold text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded-full">
                              +{notif.aggregateCount - 1}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Actions */}
                    <div className="flex items-center gap-1 flex-shrink-0 mt-1">
                      {/* Delete button (visible on hover) */}
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, notif)}
                        className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-all"
                        title="Delete notification"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      {/* Unread dot */}
                      {!notif.read && (
                        <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 flex-shrink-0" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="border-t border-slate-100 px-4 py-2.5">
              <button
                onClick={() => {
                  setIsOpen(false);
                  navigate('/notifications');
                }}
                className="w-full text-center text-xs font-semibold text-indigo-600 hover:text-indigo-700 py-1 hover:bg-indigo-50 rounded-lg transition-colors"
                id="see-all-notifications-link"
              >
                See all notifications →
              </button>
            </div>
          )}
        </div>
      )}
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
