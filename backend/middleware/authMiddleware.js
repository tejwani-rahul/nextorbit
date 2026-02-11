const { clerkClient } = require('@clerk/express');
const User = require('../models/User');

/**
 * Clerk Authentication Middleware
 * Extracts Clerk user ID from JWT and finds corresponding MongoDB user
 */
const authMiddleware = async (req, res, next) => {
  try {
    console.log('[AUTH MIDDLEWARE] Starting authentication for path:', req.path);
    console.log('[AUTH MIDDLEWARE] Request method:', req.method);
    
    // Extract Authorization header
    const authHeader = req.headers.authorization;
    console.log('[AUTH MIDDLEWARE] Authorization header value:', authHeader);
    
    // Check if Authorization header exists and is properly formatted
    if (!authHeader) {
      console.error('[AUTH MIDDLEWARE] No Authorization header found');
      return res.status(401).json({
        success: false,
        message: 'No authorization token provided.',
        code: 'NO_TOKEN'
      });
    }
    
    // Check if it's a Bearer token
    if (!authHeader.startsWith('Bearer ')) {
      console.error('[AUTH MIDDLEWARE] Invalid Authorization format. Expected "Bearer <token>"');
      return res.status(401).json({
        success: false,
        message: 'Invalid token format. Expected "Bearer <token>"',
        code: 'INVALID_FORMAT'
      });
    }
    
    // Extract the token
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    console.log('[AUTH MIDDLEWARE] Token extracted (first 20 chars):', token.substring(0, 20) + '...');
    
    // Check if token is empty
    if (!token || token.trim() === '') {
      console.error('[AUTH MIDDLEWARE] Token is empty');
      return res.status(401).json({
        success: false,
        message: 'Token is empty.',
        code: 'EMPTY_TOKEN'
      });
    }
    
    let clerkUserId = null;
    
    try {
      // Clerk JWT has 3 parts: header.payload.signature
      const tokenParts = token.split('.');
      
      if (tokenParts.length !== 3) {
        console.error('[AUTH MIDDLEWARE] Invalid JWT structure. Expected 3 parts, got:', tokenParts.length);
        return res.status(401).json({
          success: false,
          message: 'Invalid token structure.',
          code: 'INVALID_JWT_STRUCTURE'
        });
      }
      
      // Decode the payload (second part)
      const payloadBase64 = tokenParts[1];
      
      // Add padding if necessary
      const paddedPayload = payloadBase64.padEnd(payloadBase64.length + (4 - payloadBase64.length % 4) % 4, '=');
      
      console.log('[AUTH MIDDLEWARE] Decoding payload...');
      const payloadJson = Buffer.from(paddedPayload, 'base64').toString('utf-8');
      const payload = JSON.parse(payloadJson);
      
      clerkUserId = payload.sub; // Clerk user ID
      console.log('[AUTH MIDDLEWARE] Successfully decoded Clerk user ID:', clerkUserId);
      console.log('[AUTH MIDDLEWARE] Token payload:', {
        sub: payload.sub,
        iss: payload.iss,
        exp: payload.exp,
        iat: payload.iat
      });
      
    } catch (jwtError) {
      console.error('[AUTH MIDDLEWARE] Failed to decode JWT:', jwtError.message);
      console.error('[AUTH MIDDLEWARE] JWT error stack:', jwtError.stack);
      return res.status(401).json({
        success: false,
        message: 'Invalid or malformed token.',
        code: 'JWT_DECODE_ERROR',
        error: jwtError.message
      });
    }
    
    if (!clerkUserId) {
      console.error('[AUTH MIDDLEWARE] No Clerk user ID (sub) found in token payload');
      return res.status(401).json({
        success: false,
        message: 'Token does not contain user ID.',
        code: 'NO_USER_ID'
      });
    }
    
    // Get full Clerk user data
    let clerkUser;
    try {
      console.log('[AUTH MIDDLEWARE] Fetching user from Clerk...');
      clerkUser = await clerkClient.users.getUser(clerkUserId);
      console.log('[AUTH MIDDLEWARE] Got Clerk user:', {
        id: clerkUser.id,
        email: clerkUser.primaryEmailAddress?.emailAddress,
        name: `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim()
      });
    } catch (clerkError) {
      console.error('[AUTH MIDDLEWARE] Error fetching Clerk user:', clerkError.message);
      return res.status(401).json({
        success: false,
        message: 'User not found in Clerk system.',
        code: 'CLERK_USER_NOT_FOUND',
        clerkUserId: clerkUserId
      });
    }
    
    // Find corresponding MongoDB user by Clerk ID
    console.log('[AUTH MIDDLEWARE] Looking for MongoDB user with clerkUserId:', clerkUserId);
    const dbUser = await User.findOne({ clerkUserId: clerkUserId });
    
    if (!dbUser) {
      console.warn('[AUTH MIDDLEWARE] No MongoDB user found for Clerk ID:', clerkUserId);
      console.warn('[AUTH MIDDLEWARE] User needs to sync first via POST /api/auth/sync-user');
      
      // Return 401 with clear instructions
      return res.status(401).json({
        success: false,
        message: 'User account not synced. Please complete profile setup first.',
        code: 'USER_NOT_SYNCED',
        syncRequired: true,
        syncEndpoint: '/api/auth/sync-user',
        clerkUserId: clerkUserId,
        clerkUserEmail: clerkUser.primaryEmailAddress?.emailAddress,
        clerkUserName: `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim()
      });
    }
    
    console.log('[AUTH MIDDLEWARE] Found MongoDB user:', {
      _id: dbUser._id,
      email: dbUser.email,
      fullName: dbUser.fullName,
      hasMongoId: !!dbUser._id
    });
    
    // Attach both to request
    req.clerkUser = clerkUser;
    req.user = dbUser; // MongoDB user document
    
    console.log('[AUTH MIDDLEWARE] Authentication successful for user:', dbUser.email);
    
    return next();
    
  } catch (error) {
    console.error('[AUTH MIDDLEWARE] Unexpected error:', error);
    console.error('[AUTH MIDDLEWARE] Error stack:', error.stack);
    
    return res.status(500).json({
      success: false,
      message: 'Authentication server error.',
      code: 'SERVER_ERROR',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = authMiddleware;