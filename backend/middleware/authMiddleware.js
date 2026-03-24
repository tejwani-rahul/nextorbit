const User = require('../models/User');

/**
 * Clerk Authentication Middleware
 * 
 * Validates Clerk session and attaches both Clerk user and MongoDB user to req
 * Clerk handles ALL authentication - this just validates the session
 */
const authMiddleware = async (req, res, next) => {
  try {
    // clerkMiddleware() in server.js attaches auth on req.auth
    const clerkUserId = req.auth?.userId;

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.',
      });
    }

    // Find corresponding MongoDB user by Clerk ID
    const dbUser = await User.findOne({ clerkUserId });

    // Attach request shapes expected by existing controllers
    req.clerkUser = { id: clerkUserId };
    // Keep shape compatible with controllers reading req.auth.userId
    req.auth = { userId: clerkUserId };
    req.user = dbUser; // May be null if not synced yet
    req.userId = dbUser?._id?.toString(); // Use MongoDB user ID for consistency

    return next();
  } catch (error) {
    console.error('[AUTH MIDDLEWARE] Error:', error);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session.',
    });
  }
};

module.exports = authMiddleware;



// const { clerkClient } = require('@clerk/express');
// const User = require('../models/User');

// /**
//  * Clerk Authentication Middleware
//  * 
//  * Validates Clerk session and attaches both Clerk user and MongoDB user to req
//  * Clerk handles ALL authentication - this just validates the session
//  */
// const authMiddleware = async (req, res, next) => {
//   try {
//     // Get Clerk user ID from request (set by clerkMiddleware)
//     const auth = await req.auth();
//     let clerkUserId = auth?.userId;

//     // Fallback: manually extract from JWT if clerkMiddleware didn't decode
//     if (!clerkUserId && req.headers.authorization) {
//       try {
//         const token = req.headers.authorization.replace('Bearer ', '');
//         const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
//         clerkUserId = payload.sub;
//       } catch (jwtError) {
//         console.error('[AUTH MIDDLEWARE] Failed to decode JWT:', jwtError.message);
//       }
//     }

//     if (!clerkUserId) {
//       return res.status(401).json({
//         success: false,
//         message: 'Authentication required. Please sign in.',
//       });
//     }

//     // Get full Clerk user data
//     const clerkUser = await clerkClient.users.getUser(clerkUserId);

//     if (!clerkUser) {
//       return res.status(401).json({
//         success: false,
//         message: 'User not found in Clerk.',
//       });
//     }

//     // Find corresponding MongoDB user by Clerk ID
//     const dbUser = await User.findOne({ clerkUserId });

//     // Attach both to request
//     req.clerkUser = clerkUser;
//     req.user = dbUser; // May be null if not synced yet
//     req.userId = dbUser?._id?.toString(); // Use MongoDB user ID for consistency

//     return next();
//   } catch (error) {
//     console.error('[AUTH MIDDLEWARE] Error:', error);
//     return res.status(401).json({
//       success: false,
//       message: 'Invalid or expired session.',
//     });
//   }
// };

// module.exports = authMiddleware;


 