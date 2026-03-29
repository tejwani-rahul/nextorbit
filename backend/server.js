const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const { clerkMiddleware } = require('@clerk/express');

const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const skillRoutes = require('./routes/skills');
const enrollmentRoutes = require('./routes/enrollments');
const chatRoutes = require('./routes/chat');
const certificateRoutes = require('./routes/certificates');
const careerRoadmapRoutes = require('./routes/careerRoadmap');
const postRoutes = require('./routes/posts');
const commentRoutes = require('./routes/comments');
const uploadRoutes = require('./routes/upload');
const communityRoutes = require('./routes/communities');
const searchRoutes = require('./routes/search');
const notificationRoutes = require('./routes/notifications');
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

// Security & parsing middleware
// CORS Configuration - Explicitly allow frontend with credentials
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Chat-Id", "X-User-Message-Id"], // CRITICAL: Expose custom headers
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  })
);

app.use(helmet());
// Increase JSON body size limit to support LLM-generated roadmaps
// while still keeping a sane upper bound.
app.use(express.json({ limit: '2mb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Clerk middleware - validates and attaches auth info to req.auth
// Automatically detects Bearer tokens in Authorization header or session cookies
// Note: Clerk reads CLERK_SECRET_KEY and CLERK_PUBLISHABLE_KEY from environment variables
app.use(clerkMiddleware());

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
app.use('/api/posts', postRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/communities', communityRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/notifications', notificationRoutes);


// Error handling
app.use((err, req, res, next) => {
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed.',
    });
  }
  return next(err);
});

app.use(errorHandler);

const PORT = process.env.PORT || 5001;
const listener = server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server running on port ${PORT}`);
});

const gracefulShutdown = () => {
  // eslint-disable-next-line no-console
  console.log('Shutting down server...');
  listener.close(() => {
    process.exit(0);
  });
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

process.on('unhandledRejection', (err) => {
  // eslint-disable-next-line no-console
  console.error(`Unhandled Rejection: ${err.message}`);
  gracefulShutdown();
});

module.exports = app;

