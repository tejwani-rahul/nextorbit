import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, MessageSquare, ThumbsUp, Shield, AtSign, Check, Loader2 } from 'lucide-react';
import api from '../../api/axios';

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
  return `${days}d ago`;
}

export default function NotificationDropdown() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const lastUnreadFetchRef = useRef(0);
  const dropdownRef = useRef(null);

  // Fetch notifications when dropdown opens
  useEffect(() => {
    if (isOpen) fetchNotifications();
  }, [isOpen]);

  // Initial unread fetch
  useEffect(() => {
    fetchUnreadCount();
  }, []);

  // Refresh unread count when app becomes active again.
  useEffect(() => {
    const refreshUnreadOnActive = () => {
      // Basic throttle to avoid duplicate calls when both events fire together.
      const now = Date.now();
      if (now - lastUnreadFetchRef.current < 5000) return;
      if (document.visibilityState !== 'visible') return;
      fetchUnreadCount();
    };

    window.addEventListener('focus', refreshUnreadOnActive);
    document.addEventListener('visibilitychange', refreshUnreadOnActive);

    return () => {
      window.removeEventListener('focus', refreshUnreadOnActive);
      document.removeEventListener('visibilitychange', refreshUnreadOnActive);
    };
  }, []);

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

  const fetchUnreadCount = async () => {
    lastUnreadFetchRef.current = Date.now();
    try {
      const res = await api.get('/notifications?limit=1');
      setUnreadCount(res.data.unreadCount || 0);
    } catch (err) {
      // Silently fail
    }
  };

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications?limit=20');
      setNotifications(res.data.data || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleClick = async (notif) => {
    // Mark as read
    if (!notif.read) {
      try {
        await api.put(`/notifications/${notif.id || notif._id}/read`);
        setNotifications(prev =>
          prev.map(n => (n.id || n._id) === (notif.id || notif._id) ? { ...n, read: true } : n)
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (err) {
        console.error('Failed to mark as read:', err);
      }
    }

    setIsOpen(false);

    // Navigate to the post
    if (notif.postId) {
      const postId = notif.postId.id || notif.postId._id || notif.postId;
      navigate(`/forum/post/${postId}`);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors"
        title="Notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-1 ring-2 ring-white">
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
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs text-indigo-600 font-semibold hover:underline flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                Mark all read
              </button>
            )}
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
              notifications.map(notif => {
                const config = typeConfig[notif.type] || typeConfig.LIKE;
                const Icon = config.icon;
                const sender = notif.senderId;
                const senderName = sender?.fullName || sender?.username || 'Someone';
                const senderPhoto = sender?.profilePhoto;
                const actionText =
                  notif.type === 'REPLY'
                    ? 'commented on your post'
                    : notif.type === 'LIKE'
                    ? 'upvoted your post'
                    : notif.type === 'MENTION'
                    ? 'mentioned you in a comment'
                    : notif.type === 'MOD_ACTION'
                    ? (notif.message || 'took a moderation action')
                    : (notif.message || 'sent you a notification');

                return (
                  <button
                    key={notif.id || notif._id}
                    onClick={() => handleClick(notif)}
                    className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0 ${
                      !notif.read ? 'bg-indigo-50/40' : ''
                    }`}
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
                      <span className="text-xs text-slate-400 mt-0.5 block">{timeAgo(notif.createdAt)}</span>
                    </div>

                    {/* Unread dot */}
                    {!notif.read && (
                      <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 flex-shrink-0 mt-1.5" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
