const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  deleteAllNotifications,
} = require('../controllers/notificationController');

// GET    /api/notifications          — paginated list
// GET    /api/notifications/count    — lightweight unread count
// PUT    /api/notifications/read-all — mark all as read
// PUT    /api/notifications/:id/read — mark one as read
// DELETE /api/notifications/:id      — delete one
// DELETE /api/notifications          — delete all

router.get('/', authMiddleware, getNotifications);
router.get('/count', authMiddleware, getUnreadCount);
router.put('/read-all', authMiddleware, markAllAsRead);
router.put('/:id/read', authMiddleware, markAsRead);
router.delete('/:id', authMiddleware, deleteNotification);
router.delete('/', authMiddleware, deleteAllNotifications);

module.exports = router;
