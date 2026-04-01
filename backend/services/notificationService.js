/**
 * NotificationService
 *
 * Centralised notification emitter. Every controller calls
 * `NotificationService.emit()` instead of creating Notification
 * documents directly. This single service owns:
 *
 *  1. Self-notification guard   — skip if sender === recipient
 *  2. User preference check     — respect per-type and master toggles
 *  3. Deduplication / aggregate — fold rapid-fire events (e.g. LIKE) into one row
 *  4. Fire-and-forget           — callers never `await`; errors are logged internally
 */

const Notification = require('../models/Notification');
const User = require('../models/User');

// Types eligible for dedup/aggregation and their window (ms)
const DEDUP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEDUP_TYPES = new Set(['LIKE']);

// Map notification type → user preference key
const TYPE_TO_PREF_KEY = {
  REPLY: 'reply',
  LIKE: 'like',
  MENTION: 'mention',
  MOD_ACTION: 'modAction',
  FOLLOW: 'follow',
  COMMUNITY_INVITE: 'communityInvite',
};

/**
 * Check whether the recipient has this notification type enabled.
 *
 * Handles both legacy schema (`preferences.notifications` is a Boolean)
 * and new granular schema (`preferences.notifications` is an Object).
 */
async function isTypeAllowed(recipientId, type) {
  try {
    const user = await User.findById(recipientId)
      .select('preferences.notifications')
      .lean();

    if (!user) return false;

    const prefs = user.preferences?.notifications;

    // Legacy: field is a plain boolean
    if (typeof prefs === 'boolean') return prefs;

    // New granular object
    if (prefs && typeof prefs === 'object') {
      // Master toggle check
      if (prefs.enabled === false) return false;

      const key = TYPE_TO_PREF_KEY[type];
      if (key && prefs[key] === false) return false;
    }

    // Default: allow
    return true;
  } catch (err) {
    // If preference check fails, allow the notification (fail-open)
    console.error('[NotificationService] Preference check error:', err.message);
    return true;
  }
}

/**
 * Emit a notification.
 *
 * @param {Object} payload
 * @param {import('mongoose').Types.ObjectId} payload.recipientId
 * @param {import('mongoose').Types.ObjectId} payload.senderId
 * @param {string}  payload.type         — REPLY | LIKE | MENTION | MOD_ACTION | FOLLOW | COMMUNITY_INVITE
 * @param {import('mongoose').Types.ObjectId} [payload.postId]
 * @param {import('mongoose').Types.ObjectId} [payload.commentId]
 * @param {import('mongoose').Types.ObjectId} [payload.communityId]
 * @param {string}  [payload.message]
 */
function emit(payload) {
  // Fire-and-forget: run in background, never block the caller
  _emitAsync(payload).catch((err) =>
    console.error('[NotificationService] Unhandled emit error:', err.message)
  );
}

async function _emitAsync({
  recipientId,
  senderId,
  type,
  postId = null,
  commentId = null,
  communityId = null,
  message = '',
}) {
  // 1. Self-notification guard
  if (recipientId.toString() === senderId.toString()) return;

  // 2. User preference check
  const allowed = await isTypeAllowed(recipientId, type);
  if (!allowed) return;

  // 3. Deduplication / aggregation for eligible types
  if (DEDUP_TYPES.has(type) && postId) {
    const windowStart = new Date(Date.now() - DEDUP_WINDOW_MS);

    const existing = await Notification.findOne({
      recipientId,
      type,
      postId,
      read: false,
      lastActivityAt: { $gte: windowStart },
    }).sort({ lastActivityAt: -1, createdAt: -1 });

    if (existing) {
      // Bump the aggregate count and refresh activity ordering timestamp.
      existing.aggregateCount += 1;
      existing.message = _buildAggregateMessage(type, existing.aggregateCount);
      existing.lastActivityAt = new Date();
      await existing.save();
      return;
    }
  }

  // 4. Create new notification
  await Notification.create({
    recipientId,
    senderId,
    type,
    postId,
    commentId,
    communityId,
    lastActivityAt: new Date(),
    message: message || _buildDefaultMessage(type),
  });
}

// ---------------------------------------------------------------------------
// Message helpers
// ---------------------------------------------------------------------------

function _buildDefaultMessage(type) {
  switch (type) {
    case 'REPLY':
      return 'commented on your post';
    case 'LIKE':
      return 'upvoted your post';
    case 'MENTION':
      return 'mentioned you in a comment';
    case 'MOD_ACTION':
      return 'took a moderation action';
    case 'FOLLOW':
      return 'started following you';
    case 'COMMUNITY_INVITE':
      return 'invited you to a community';
    default:
      return 'sent you a notification';
  }
}

function _buildAggregateMessage(type, count) {
  switch (type) {
    case 'LIKE':
      return `${count} people upvoted your post`;
    default:
      return `${count} new ${type.toLowerCase()} notifications`;
  }
}

module.exports = { emit };
