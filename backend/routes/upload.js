const express = require('express');
const router = express.Router();
const multer = require('multer');
const authMiddleware = require('../middleware/authMiddleware');
const {
  uploadImage,
  uploadCommunityAvatar,
  uploadCommunityBanner,
  uploadUserBanner,
} = require('../controllers/uploadController');

// Configure multer to use memory storage
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only images are allowed'));
    }
  },
});

router.post('/', authMiddleware, upload.array('images', 4), uploadImage);
router.post('/community-avatar', authMiddleware, upload.single('avatar'), uploadCommunityAvatar);
router.post('/community-banner', authMiddleware, upload.single('banner'), uploadCommunityBanner);
router.post('/user-banner', authMiddleware, upload.single('banner'), uploadUserBanner);

module.exports = router;
