const { uploadImageToCloudinary } = require('../utils/cloudinary');

const uploadImage = async (req, res) => {
  try {
    if (!req.file && (!req.files || req.files.length === 0)) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    if (req.files && req.files.length > 0) {
      const uploadPromises = req.files.map(file => uploadImageToCloudinary(file.buffer));
      const results = await Promise.all(uploadPromises);
      const data = results.map(result => ({ url: result.url, publicId: result.publicId }));
      return res.status(200).json({ success: true, data });
    } else if (req.file) {
      // Fallback for logic where .single is passed directly elsewhere just in case
      const result = await uploadImageToCloudinary(req.file.buffer);
      return res.status(200).json({
        success: true,
        data: [{
          url: result.url,
          publicId: result.publicId,
        }],
      });
    }
  } catch (error) {
    console.error('Error uploading image:', error);
    res.status(500).json({ success: false, message: 'Image upload failed' });
  }
};

const uploadCommunityAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const result = await uploadImageToCloudinary(req.file.buffer, 'forum/community-logos');
    return res.status(200).json({
      success: true,
      data: {
        url: result.url,
        publicId: result.publicId,
      },
    });
  } catch (error) {
    console.error('Error uploading community avatar:', error);
    res.status(500).json({ success: false, message: 'Community avatar upload failed' });
  }
};

const uploadCommunityBanner = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const result = await uploadImageToCloudinary(req.file.buffer, 'forum/community-banners');
    return res.status(200).json({
      success: true,
      data: {
        url: result.url,
        publicId: result.publicId,
      },
    });
  } catch (error) {
    console.error('Error uploading community banner:', error);
    res.status(500).json({ success: false, message: 'Community banner upload failed' });
  }
};

const uploadUserBanner = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const result = await uploadImageToCloudinary(req.file.buffer, 'users/profile-banners');
    return res.status(200).json({
      success: true,
      data: {
        url: result.url,
        publicId: result.publicId,
      },
    });
  } catch (error) {
    console.error('Error uploading user banner:', error);
    res.status(500).json({ success: false, message: 'User banner upload failed' });
  }
};

module.exports = {
  uploadImage,
  uploadCommunityAvatar,
  uploadCommunityBanner,
  uploadUserBanner,
};
