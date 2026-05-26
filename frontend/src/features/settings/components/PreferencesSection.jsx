import { useState, useEffect, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Bell, Mail, MessageSquare, ThumbsUp, AtSign, Shield, Loader2, Check } from 'lucide-react';
import api from '../../../api/axios';

const NOTIFICATION_TYPES = [
  {
    key: 'reply',
    label: 'Replies',
    description: 'When someone comments on your post',
    icon: MessageSquare,
    color: 'text-blue-500',
    bg: 'bg-blue-50',
  },
  {
    key: 'like',
    label: 'Likes',
    description: 'When someone upvotes your post',
    icon: ThumbsUp,
    color: 'text-emerald-500',
    bg: 'bg-emerald-50',
  },
  {
    key: 'mention',
    label: 'Mentions',
    description: 'When someone @mentions you in a comment',
    icon: AtSign,
    color: 'text-indigo-500',
    bg: 'bg-indigo-50',
  },
  {
    key: 'modAction',
    label: 'Moderation',
    description: 'Community moderation actions on your content',
    icon: Shield,
    color: 'text-amber-500',
    bg: 'bg-amber-50',
  },
];

const PreferencesSection = () => {
  const currentUser = useSelector((state) => state.auth.user);

  // Local state for preferences (hydrated from backend)
  const [prefs, setPrefs] = useState({
    notifications: {
      enabled: true,
      reply: true,
      like: true,
      mention: true,
      modAction: true,
    },
    emailUpdates: true,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (savedTimeoutRef.current) {
        clearTimeout(savedTimeoutRef.current);
      }
    };
  }, []);

  // Hydrate from the current user's backend preferences
  useEffect(() => {
    if (currentUser?.preferences) {
      const serverPrefs = currentUser.preferences;

      // Handle legacy boolean `notifications` field
      const notifPrefs =
        serverPrefs.notifications && typeof serverPrefs.notifications === 'object'
          ? serverPrefs.notifications
          : {
              enabled: serverPrefs.notifications !== false,
              reply: true,
              like: true,
              mention: true,
              modAction: true,
            };

      setPrefs({
        notifications: {
          enabled: notifPrefs.enabled !== false,
          reply: notifPrefs.reply !== false,
          like: notifPrefs.like !== false,
          mention: notifPrefs.mention !== false,
          modAction: notifPrefs.modAction !== false,
        },
        emailUpdates: serverPrefs.emailUpdates !== false,
      });
    }
  }, [currentUser]);

  // Persist to backend
  const persistPreferences = useCallback(
    async (updatedPrefs) => {
      setSaving(true);
      setSaved(false);
      try {
        await api.put('/user/preferences', { preferences: updatedPrefs });
        setSaved(true);
        if (savedTimeoutRef.current) {
          clearTimeout(savedTimeoutRef.current);
        }
        savedTimeoutRef.current = setTimeout(() => {
          setSaved(false);
          savedTimeoutRef.current = null;
        }, 2000);
      } catch (err) {
        console.error('Failed to save preferences:', err);
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const handleMasterToggle = () => {
    const newEnabled = !prefs.notifications.enabled;
    const updated = {
      ...prefs,
      notifications: {
        ...prefs.notifications,
        enabled: newEnabled,
      },
    };
    setPrefs(updated);
    persistPreferences(updated);
  };

  const handleTypeToggle = (key) => {
    const updated = {
      ...prefs,
      notifications: {
        ...prefs.notifications,
        [key]: !prefs.notifications[key],
      },
    };
    setPrefs(updated);
    persistPreferences(updated);
  };

  const handleEmailToggle = () => {
    const updated = { ...prefs, emailUpdates: !prefs.emailUpdates };
    setPrefs(updated);
    persistPreferences(updated);
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Preferences</h2>
        <p className="text-gray-600 mt-1">Customize your NextOrbit experience</p>
      </div>

      {/* Save indicator */}
      {(saving || saved) && (
        <div className="flex items-center gap-2 text-sm">
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
              <span className="text-slate-500">Saving...</span>
            </>
          ) : (
            <>
              <Check className="w-4 h-4 text-emerald-500" />
              <span className="text-emerald-600 font-medium">Saved</span>
            </>
          )}
        </div>
      )}

      {/* Notifications */}
      <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-200">
        {/* Header + Master Toggle */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center">
              <Bell className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Notifications</h3>
              <p className="text-sm text-gray-600">Control which notifications you receive</p>
            </div>
          </div>
          <button
            onClick={handleMasterToggle}
            className={`relative w-14 h-7 rounded-full transition-colors ${
              prefs.notifications.enabled ? 'bg-blue-900' : 'bg-slate-300'
            }`}
            aria-label="Toggle all notifications"
            id="master-notification-toggle"
          >
            <div
              className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform shadow-sm ${
                prefs.notifications.enabled ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Per-type toggles */}
        <div
          className={`space-y-2 transition-opacity duration-300 ${
            prefs.notifications.enabled ? 'opacity-100' : 'opacity-40 pointer-events-none'
          }`}
        >
          {NOTIFICATION_TYPES.map(({ key, label, description, icon: Icon, color, bg }) => (
            <div
              key={key}
              className="flex items-center justify-between p-4 bg-white rounded-[20px] border border-slate-200"
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 ${bg} rounded-full flex items-center justify-center`}>
                  <Icon className={`w-4 h-4 ${color}`} />
                </div>
                <div>
                  <p className="font-medium text-gray-900 text-sm">{label}</p>
                  <p className="text-xs text-gray-500">{description}</p>
                </div>
              </div>
              <button
                onClick={() => handleTypeToggle(key)}
                className={`relative w-12 h-6 rounded-full transition-colors ${
                  prefs.notifications[key] ? 'bg-indigo-500' : 'bg-slate-300'
                }`}
                aria-label={`Toggle ${label.toLowerCase()} notifications`}
                id={`notification-toggle-${key}`}
              >
                <div
                  className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform shadow-sm ${
                    prefs.notifications[key] ? 'translate-x-6' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Email Updates */}
      <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-200">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center">
            <Mail className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Email Updates</h3>
            <p className="text-sm text-gray-600">Receive course updates and recommendations</p>
          </div>
        </div>

        <div className="flex items-center justify-between p-4 bg-white rounded-[20px] border border-slate-200">
          <div>
            <p className="font-medium text-gray-900">Email Notifications</p>
            <p className="text-sm text-gray-600">Receive important updates via email</p>
          </div>
          <button
            onClick={handleEmailToggle}
            className={`relative w-14 h-7 rounded-full transition-colors ${
              prefs.emailUpdates ? 'bg-blue-900' : 'bg-slate-300'
            }`}
            id="email-updates-toggle"
          >
            <div
              className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform shadow-sm ${
                prefs.emailUpdates ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Theme (Placeholder) */}
      <div className="p-6 bg-slate-50 rounded-[24px] border border-slate-200">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center">
            <span className="text-white text-xs font-bold">Aa</span>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Appearance</h3>
            <p className="text-sm text-gray-600">Customize the look and feel</p>
          </div>
        </div>

        <div className="p-4 bg-blue-50 border border-blue-200 rounded-[20px] text-blue-800 text-sm">
          <p>Theme customization coming soon!</p>
        </div>
      </div>
    </div>
  );
};

export default PreferencesSection;
