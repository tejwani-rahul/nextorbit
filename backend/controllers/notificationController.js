const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// ---------------------------------------------------------------------------
// GET /api/notifications
// Paginated list of notifications for the current user.
// ---------------------------------------------------------------------------
exports.getNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find({ recipientId: req.user._id })
        .populate('senderId', 'fullName username profilePhoto clerkUserId')
        .populate('postId', 'content')
        .populate('communityId', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Notification.countDocuments({ recipientId: req.user._id }),
      Notification.countDocuments({ recipientId: req.user._id, read: false }),
    ]);

    return res.status(200).json({
      success: true,
      data: notifications,
      unreadCount,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error('[GET NOTIFICATIONS] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
  }
};

// ---------------------------------------------------------------------------
// GET /api/notifications/count
// Lightweight endpoint that returns only the unread count.
// ---------------------------------------------------------------------------
exports.getUnreadCount = async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipientId: req.user._id,
      read: false,
    });

    return res.status(200).json({ success: true, unreadCount });
  } catch (error) {
    console.error('[UNREAD COUNT] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch unread count' });
  }
};

// ---------------------------------------------------------------------------
// PUT /api/notifications/:id/read
// Mark a single notification as read.
// ---------------------------------------------------------------------------
exports.markAsRead = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID' });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user._id },
      { read: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    return res.status(200).json({ success: true, data: notification });
  } catch (error) {
    console.error('[MARK READ] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to mark notification as read' });
  }
};

// ---------------------------------------------------------------------------
// PUT /api/notifications/read-all
// Mark all of the current user's notifications as read.
// ---------------------------------------------------------------------------
exports.markAllAsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipientId: req.user._id, read: false },
      { read: true }
    );

    return res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    console.error('[MARK ALL READ] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to mark all as read' });
  }
};

// ---------------------------------------------------------------------------
// DELETE /api/notifications/:id
// Delete a single notification owned by the current user.
// ---------------------------------------------------------------------------
exports.deleteNotification = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID' });
    }

    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientId: req.user._id,
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    return res.status(200).json({ success: true, message: 'Notification deleted' });
  } catch (error) {
    console.error('[DELETE NOTIFICATION] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete notification' });
  }
};

// ---------------------------------------------------------------------------
// DELETE /api/notifications
// Delete ALL notifications for the current user.
// ---------------------------------------------------------------------------
exports.deleteAllNotifications = async (req, res) => {
  try {
    await Notification.deleteMany({ recipientId: req.user._id });

    return res.status(200).json({ success: true, message: 'All notifications deleted' });
  } catch (error) {
    console.error('[DELETE ALL NOTIFICATIONS] Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete notifications' });
  }
};
