require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/config');
const { logger, correlationMiddleware } = require('./utils/logger');
const { globalRateLimiter } = require('./middleware/rateLimitMiddleware');
const metricsService = require('./services/metricsService');
const redisClient = require('./db/redis');
const mongoClient = require('./db/mongodb');
const rateLimiter = require('./services/rateLimiter');

// Routes
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const testRoutes = require('./routes/test');

const app = express();

// Security middleware
app.use(helmet());
app.use(cors(config.security.cors));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Correlation ID middleware
app.use(correlationMiddleware);

// Metrics tracking middleware
app.use(metricsService.trackApiMetrics());

// Apply global rate limiting to all routes
app.use(globalRateLimiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/test', testRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Rate Limiter API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      admin: '/api/admin',
      test: '/api/test',
    },
    docs: '/api/docs',
  });
});

// Health check endpoint (no rate limiting)
app.get('/health', async (req, res) => {
  const [redisHealth, mongoHealth] = await Promise.all([
    redisClient.healthCheck(),
    mongoClient.healthCheck(),
  ]);

  const healthy = redisHealth.healthy && mongoHealth.healthy;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    redis: redisHealth,
    mongodb: mongoHealth,
  });
});

// Metrics endpoint
app.get('/metrics', async (req, res) => {
  try {
    const metrics = await metricsService.getMetrics();
    res.set('Content-Type', metricsService.register.contentType);
    res.send(metrics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    correlationId: req.correlationId,
  });
});

// Initialize connections and start server
async function startServer() {
  try {
    // Connect to Redis (optional - will use fallback if unavailable)
    logger.info('Connecting to Redis...');
    try {
      await redisClient.connect();
      logger.info('✅ Redis connected successfully');
    } catch (error) {
      logger.warn('⚠️  Redis unavailable - running in fallback mode (requests will be allowed)');
    }

    // Connect to MongoDB
    logger.info('Connecting to MongoDB...');
    await mongoClient.connect();

    // Initialize rate limiter (will use fallback if Redis unavailable)
    logger.info('Initializing rate limiter...');
    try {
      await rateLimiter.initialize();
      logger.info('✅ Rate limiter initialized');
    } catch (error) {
      logger.warn('⚠️  Rate limiter in fallback mode');
    }

    // Start server
    const PORT = config.server.port;
    app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
      logger.info(`Environment: ${config.server.nodeEnv}`);
      logger.info(`Rate limiting: ${config.rateLimit.enabled ? 'enabled' : 'disabled'}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  
  await redisClient.disconnect();
  await mongoClient.disconnect();
  
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully...');
  
  await redisClient.disconnect();
  await mongoClient.disconnect();
  
  process.exit(0);
});

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Start the server
startServer();

module.exports = app;
