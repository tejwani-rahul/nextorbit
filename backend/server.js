const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const path = require('path');
const { clerkMiddleware } = require('@clerk/express');

const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const skillRoutes = require('./routes/skills');
const forumRoutes = require('./routes/forum');
const enrollmentRoutes = require('./routes/enrollments');
const chatRoutes = require('./routes/chat');
const certificateRoutes = require('./routes/certificates');
const careerRoadmapRoutes = require('./routes/careerRoadmap');
const errorHandler = require('./middleware/errorHandler');


// Load environment variables FIRST
dotenv.config();

const app = express();
const server = http.createServer(app);

// Validate required environment variables
['MONGO_URI', 'CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY'].forEach((key) => {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
});

// Debug: Log Clerk keys (first/last 10 chars only for security)
console.log('[CLERK CONFIG] Publishable Key:', process.env.CLERK_PUBLISHABLE_KEY?.slice(0, 10) + '...');
console.log('[CLERK CONFIG] Secret Key:', process.env.CLERK_SECRET_KEY?.slice(0, 10) + '...');

// Database connection
connectDB();

console.log('[STARTUP] Initializing middleware stack...');

// ============================================
// LAYER 1: Request Logging (FIRST - logs everything)
// ============================================
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  const origin = req.get('origin') || 'no-origin';
  console.log(`\n[${timestamp}] ==== INCOMING REQUEST ====`);
  console.log(`[REQUEST] ${req.method} ${req.path}`);
  console.log(`[REQUEST] Origin: ${origin}`);
  console.log(`[REQUEST] Headers:`, {
    'Content-Type': req.get('Content-Type') || 'none',
    'Authorization': req.get('Authorization') ? 'Bearer ***' : 'none',
    'Access-Control-Request-Method': req.get('Access-Control-Request-Method') || 'none',
    'Access-Control-Request-Headers': req.get('Access-Control-Request-Headers') || 'none'
  });
  
  next();
});

// ============================================
// LAYER 2: CORS (using npm cors package)
// ============================================
app.use(
  cors({
    origin: function(origin, callback) {
      const allowedOrigins = ['http://localhost:5173', 'http://localhost:3000'];
      if (!origin || allowedOrigins.includes(origin)) {
        console.log(`[CORS] Allowing origin: ${origin || 'same-origin'}`);
        callback(null, true);
      } else {
        console.error(`[CORS] Rejecting origin: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Cache-Control'],
    exposedHeaders: ['X-Total-Count', 'X-Chat-Id', 'X-User-Message-Id'],
    optionsSuccessStatus: 204
  })
);

// ============================================
// LAYER 3: Security Headers (Helmet)
// ============================================
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // Valid: same-origin | same-origin-allow-popups | false
    crossOriginEmbedderPolicy: false // Disable to allow cross-origin resources
  })
);

// ============================================
// LAYER 4: Request Parsing
// ============================================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// ============================================
// LAYER 5: Explicit OPTIONS Handler (catches any edge cases)
// ============================================
app.options('*', (req, res) => {
  console.log(`[OPTIONS] Handling preflight for ${req.method} ${req.path}`);
  
  const origin = req.get('origin');
  const allowedOrigins = ['http://localhost:5173', 'http://localhost:3000'];
  
  if (!origin || allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin || '*');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Cache-Control');
    res.header('Access-Control-Expose-Headers', 'X-Total-Count, X-Chat-Id, X-User-Message-Id');
    res.header('Vary', 'Origin');
    
    console.log(`[OPTIONS] ✓ Sent 204 with CORS headers to origin: ${origin || 'same'}`);
    return res.sendStatus(204);
  } else {
    console.error(`[OPTIONS] ✗ Origin not allowed: ${origin}`);
    return res.sendStatus(403);
  }
});

// ============================================
// LAYER 6: Clerk Authentication
// ============================================
// Clerk middleware - validates and attaches auth info to req.auth
// Automatically detects Bearer tokens in Authorization header or session cookies
// Note: Clerk reads CLERK_SECRET_KEY and CLERK_PUBLISHABLE_KEY from environment variables
app.use(clerkMiddleware());

console.log('[STARTUP] Middleware stack initialized successfully');


// const limiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   max: 100,
//   standardHeaders: true,
//   legacyHeaders: false,
//   message: {
//     success: false,
//     message: 'Too many requests from this IP, please try again after 15 minutes.',
//   },
// });
// app.use(limiter);

// ============================================
// Debugging: Log all POST/PUT/DELETE requests
// ============================================
app.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    console.log(`\n[ROUTE HANDLER] ${req.method} ${req.originalUrl} received`);
    console.log(`[ROUTE HANDLER] Matched path: ${req.path}`);
    console.log(`[ROUTE HANDLER] Base URL: ${req.baseUrl}`);
  }
  next();
});

// Routes
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'NextOrbit API is healthy.' });
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/enrollments', enrollmentRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/roadmap', careerRoadmapRoutes);


app.use('/forum', forumRoutes);



// ============================================
// Error Handling Middleware
// ============================================

// Catch 404 and forward to error handler
app.use((req, res, next) => {
  console.log(`[404] Route not found: ${req.method} ${req.path}`);
  const err = new Error(`Route not found: ${req.method} ${req.path}`);
  err.status = 404;
  next(err);
});

// CORS Error handler
app.use((err, req, res, next) => {
  if (err.message === 'Not allowed by CORS') {
    console.error(`[CORS ERROR] Origin not allowed: ${req.get('origin')}`);
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed by CORS policy.',
      error: err.message
    });
  }
  next(err);
});

// General error handler
app.use((err, req, res, next) => {
  console.error(`\n[ERROR HANDLER] Exception caught!`);
  console.error(`[ERROR HANDLER] Method: ${req.method} ${req.path}`);
  console.error(`[ERROR HANDLER] Status: ${err.status || 500}`);
  console.error(`[ERROR HANDLER] Message: ${err.message}`);
  console.error(`[ERROR HANDLER] Stack:`, err.stack);
  
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  
  res.status(status).json({
    success: false,
    status: status,
    message: message,
    path: req.path,
    method: req.method,
    timestamp: new Date().toISOString(),
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      details: err
    })
  });
});

// Use default error handler from middleware
app.use((err, req, res, next) => {
  // If headers already sent, delegate to default Express error handler
  if (res.headersSent) {
    return next(err);
  }
  // Call the imported errorHandler (if different from above)
  if (typeof errorHandler === 'function') {
    errorHandler(err, req, res, next);
  }
});

const PORT = process.env.PORT || 5000;
const listener = server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`\n[STARTUP] ✓ Server running on port ${PORT}`);
  console.log(`[STARTUP] ✓ CORS enabled for http://localhost:5173`);
  console.log(`[STARTUP] ✓ All middleware configured`);
  console.log(`[STARTUP] ✓ Ready to accept requests\n`);
});

const gracefulShutdown = () => {
  // eslint-disable-next-line no-console
  console.log('\n[SHUTDOWN] Server shutting down...');
  listener.close(() => {
    console.log('[SHUTDOWN] Server stopped');
    process.exit(0);
  });
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

process.on('unhandledRejection', (reason, promise) => {
  // eslint-disable-next-line no-console
  console.error(`\n[UNHANDLED REJECTION] Promise:`, promise);
  console.error(`[UNHANDLED REJECTION] Reason:`, reason);
  gracefulShutdown();
});

process.on('uncaughtException', (err) => {
  // eslint-disable-next-line no-console
  console.error(`\n[UNCAUGHT EXCEPTION] Error:`, err);
  gracefulShutdown();
});

module.exports = app;

