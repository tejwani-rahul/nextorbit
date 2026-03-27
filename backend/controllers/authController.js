const User = require('../models/User');

/**
 * Generate a unique username from fullName.
 * On E11000 duplicate key, retries with random suffix (up to 5 attempts).
 */
async function generateUsername(fullName) {
  const base = (fullName || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20) || 'user';

  // First try: just the base
  const existing = await User.findOne({ username: base });
  if (!existing) return base;

  // If base is taken, append random digits and try
  for (let i = 0; i < 5; i++) {
    const suffix = Math.floor(1000 + Math.random() * 9000); // 4-digit
    const candidate = `${base}${suffix}`;
    const taken = await User.findOne({ username: candidate });
    if (!taken) return candidate;
  }

  // Fallback: use base36 timestamp, capped to username max length
  const timestamp = Date.now().toString(36);
  return (base + timestamp).slice(0, 30);
}

/**
 * Sync Clerk User to MongoDB
 * 
 * Called after Clerk authentication completes.
 * Stores ONLY user metadata in MongoDB (not authentication data).
 */
exports.syncUser = async (req, res) => {
  try {
    console.log('[SYNC] Received request body:', req.body);
    
    // Extract Clerk user ID from authenticated request
    const auth = await req.auth();
    let clerkUserId = auth?.userId;

    // Fallback: If clerkMiddleware didn't decode the token, manually extract from JWT
    if (!clerkUserId && req.headers.authorization) {
      try {
        const token = req.headers.authorization.replace('Bearer ', '');
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
        clerkUserId = payload.sub; // User ID is in the 'sub' claim
      } catch (jwtError) {
        console.error('[SYNC] Failed to decode JWT:', jwtError.message);
      }
    }

    console.log('[SYNC] Clerk User ID:', clerkUserId);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Not authenticated. Please sign in.',
      });
    }

    // Get user data from request body (sent by frontend after Clerk auth)
    const { fullName, email, profilePhoto, signInMethod } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required.',
      });
    }

    // Find or create user in MongoDB
    let user = await User.findOne({ clerkUserId });

    if (user) {
      // Update existing user
      user.fullName = fullName || user.fullName;
      user.email = email;
      user.profilePhoto = profilePhoto || user.profilePhoto;
      user.signInMethod = signInMethod || user.signInMethod;
      await user.save();
      
      console.log(`[SYNC] Updated user: ${email} (${signInMethod})`);
    } else {
      // Create new user with auto-generated username
      const username = await generateUsername(fullName || email.split('@')[0]);

      // Try to create; retry on E11000 duplicate key for username
      let created = false;
      let attempts = 0;
      let lastError = null;

      while (!created && attempts < 5) {
        try {
          const candidateUsername = attempts === 0 
            ? username 
            : `${username}${Math.floor(1000 + Math.random() * 9000)}`;
          
          user = await User.create({
            clerkUserId,
            fullName: fullName || email.split('@')[0],
            email,
            username: candidateUsername,
            profilePhoto: profilePhoto || '',
            signInMethod: signInMethod || 'unknown',
          });
          created = true;
          console.log(`[SYNC] Created user: ${email} (${signInMethod}) username: ${candidateUsername}`);
        } catch (err) {
          if (err.code === 11000 && err.keyPattern?.username) {
            attempts++;
            lastError = err;
            console.log(`[SYNC] Username collision, retrying (attempt ${attempts})`);
          } else {
            throw err; // Non-duplicate error, re-throw
          }
        }
      }

      if (!created) {
        console.error('[SYNC] Failed to generate unique username after 5 attempts', lastError);
        return res.status(500).json({
          success: false,
          message: 'Failed to generate a unique username. Please try again.',
        });
      }
    }


    // Prevent browser caching to avoid 304 responses on signup/signin
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');  
    
    return res.status(200).json({
      success: true,
      user: user.toJSON(),
    });
  } catch (error) {
    console.error('[SYNC] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to sync user.',
      error: error.message,
    });
  }
};

/**
 * Get Current User from MongoDB
 * 
 * Returns MongoDB user data for the authenticated Clerk user.
 */
exports.getCurrentUser = async (req, res) => {
  try {
    const auth = await req.auth();
    let clerkUserId = auth?.userId;

    // Fallback: manually extract from JWT if clerkMiddleware didn't decode
    if (!clerkUserId && req.headers.authorization) {
      try {
        const token = req.headers.authorization.replace('Bearer ', '');
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
        clerkUserId = payload.sub;
      } catch (jwtError) {
        console.error('[GET USER] Failed to decode JWT:', jwtError.message);
      }
    }

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Not authenticated. Please sign in.',
      });
    }

    const user = await User.findOne({ clerkUserId });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found. Please sync your account.',
      });
    }

    return res.status(200).json({
      success: true,
      user: user.toJSON(),
    });
  } catch (error) {
    console.error('[GET USER] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to get user.',
      error: error.message,
    });
  }
};

/**
 * Update User Profile
 * 
 * Updates user profile (fullName, profilePhoto) in MongoDB.
 * Frontend should also update Clerk profile separately.
 */
exports.updateUserProfile = async (req, res) => {
  try {
    const auth = await req.auth();
    let clerkUserId = auth?.userId;

    // Fallback: manually extract from JWT if clerkMiddleware didn't decode
    if (!clerkUserId && req.headers.authorization) {
      try {
        const token = req.headers.authorization.replace('Bearer ', '');
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
        clerkUserId = payload.sub;
      } catch (jwtError) {
        console.error('[UPDATE PROFILE] Failed to decode JWT:', jwtError.message);
      }
    }

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Not authenticated. Please sign in.',
      });
    }

    const { fullName, email, profilePhoto } = req.body;
    const hasFullName = fullName !== undefined;
    const hasEmail = email !== undefined;
    const hasProfilePhoto = profilePhoto !== undefined;
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!hasFullName && !hasEmail && !hasProfilePhoto) {
      return res.status(400).json({
        success: false,
        message: 'At least one field (fullName, email, or profilePhoto) is required.',
      });
    }

    const user = await User.findOne({ clerkUserId });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    // Update fields (these should match what's updated in Clerk)
    if (hasFullName) user.fullName = fullName;
    if (hasEmail) {
      const trimmedEmail = typeof email === 'string' ? email.trim() : '';

      if (!trimmedEmail) {
        return res.status(400).json({
          success: false,
          message: 'Email cannot be empty.',
        });
      }

      if (!emailPattern.test(trimmedEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Valid email is required.',
        });
      }

      user.email = trimmedEmail;
    }
    if (hasProfilePhoto) user.profilePhoto = profilePhoto;

    await user.save();

    console.log(`[UPDATE PROFILE] Updated user: ${user.email} - Fields: ${Object.keys(req.body).join(', ')}`);

    return res.status(200).json({
      success: true,
      user: user.toJSON(),
      message: 'Profile updated successfully',
    });
  } catch (error) {
    console.error('[UPDATE PROFILE] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update profile.',
      error: error.message,
    });
  }
};

