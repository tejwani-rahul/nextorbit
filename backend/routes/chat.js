const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');
const authMiddleware = require('../middleware/authMiddleware');

// All routes require authentication
router.use(authMiddleware);

// Send a message and get AI response
router.post('/message', chatController.sendMessage);

router.post('/simulate', chatController.simulateSendMessage);

// Get chat history for a specific chat
router.get('/history/:chatId', chatController.getChatHistory);

// Get all chat sessions for the user
router.get('/chats', chatController.getAllChats);

// Create a new chat session
router.post('/new', chatController.createNewChat);

// Delete a specific chat
router.delete('/:chatId', chatController.deleteChat);

// Delete all chats for the user
router.delete('/all/delete', chatController.deleteAllChats);

module.exports = router;
