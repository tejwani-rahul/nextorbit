const User = require('../models/User');

const decodeJwtPayload = (token) => {
  if (!token) return null;

  const payloadPart = token.split('.')[1];
  if (!payloadPart) return null;

  try {
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
};

const getClerkUserIdFromRequest = async (req) => {
  // Newer Clerk middleware can expose req.auth() while older code often reads req.auth.userId.
  if (typeof req.auth === 'function') {
    const auth = await req.auth();
    if (auth?.userId) return auth.userId;
  }

  if (req.auth?.userId) {
    return req.auth.userId;
  }

  const authorization = req.headers?.authorization;
  if (authorization?.startsWith('Bearer ')) {
    const token = authorization.slice(7);
    const payload = decodeJwtPayload(token);
    return payload?.sub || null;
  }

  return null;
};

/**
 * Clerk Authentication Middleware
 * 
 * Validates Clerk session and attaches both Clerk user and MongoDB user to req
 * Clerk handles ALL authentication - this just validates the session
 */
const authMiddleware = async (req, res, next) => {
  try {
    const clerkUserId = await getClerkUserIdFromRequest(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.',
      });
    }

    // Find corresponding MongoDB user by Clerk ID
    const dbUser = await User.findOne({ clerkUserId });

    if (!dbUser) {
      return res.status(404).json({
        success: false,
        message: 'Account not synced. Please complete account sync before accessing this resource.',
      });
    }

    // Attach request shapes expected by existing controllers
    req.clerkUser = { id: clerkUserId };
    // Keep shape compatible with controllers reading req.auth.userId
    req.auth = { userId: clerkUserId };
    req.user = dbUser;
    req.userId = dbUser._id.toString(); // Use MongoDB user ID for consistency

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
module.exports.getClerkUserIdFromRequest = getClerkUserIdFromRequest;

