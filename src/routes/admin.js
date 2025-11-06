const express = require('express');
const { body, query, validationResult } = require('express-validator');
const User = require('../models/User');
const rateLimiter = require('../services/rateLimiter');
const auditService = require('../services/auditService');
const redisClient = require('../db/redis');
const mongoClient = require('../db/mongodb');
const config = require('../config/config');
const metricsService = require('../services/metricsService');

const router = express.Router();

// Admin authentication middleware
const adminAuth = (req, res, next) => {
  const apiKey = req.headers['x-admin-key'];
  
  if (apiKey !== config.admin.apiKey) {
    return res.status(403).json({ error: 'Forbidden - Admin access required' });
  }
  
  next();
};

/**
 * GET /api/admin/health
 * System health check
 */
router.get('/health', adminAuth, async (req, res) => {
  try {
    const [redisHealth, mongoHealth] = await Promise.all([
      redisClient.healthCheck(),
      mongoClient.healthCheck(),
    ]);

    const health = {
      status: redisHealth.healthy && mongoHealth.healthy ? 'healthy' : 'degraded',
      timestamp: new Date(),
      services: {
        redis: redisHealth,
        mongodb: mongoHealth,
      },
      rateLimit: {
        enabled: config.rateLimit.enabled,
        circuitBreakerOpen: redisClient.isCircuitOpen(),
      },
    };

    const statusCode = health.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    res.status(500).json({ error: 'Health check failed', message: error.message });
  }
});

/**
 * GET /api/admin/stats
 * Get rate limiting statistics
 */
router.get('/stats', adminAuth, [
  query('userId').optional().isString(),
  query('route').optional().isString(),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const filters = {
      userId: req.query.userId,
      route: req.query.route,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    };

    const stats = await auditService.getStatistics(filters);
    res.json(stats);
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

/**
 * POST /api/admin/limits
 * Update rate limits for a user
 */
router.post('/limits', adminAuth, [
  body('userId').isString(),
  body('points').optional().isInt({ min: 1 }),
  body('duration').optional().isInt({ min: 1000 }),
  body('tier').optional().isIn(['anonymous', 'standard', 'premium', 'admin']),
  body('exempt').optional().isBoolean(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { userId, points, duration, tier, exempt } = req.body;

    const update = {};
    if (points && duration) {
      update.customRateLimits = { points, duration };
    }
    if (tier) {
      update.tier = tier;
    }
    if (typeof exempt === 'boolean') {
      update.rateLimitExempt = exempt;
    }

    const user = await User.findByIdAndUpdate(
      userId,
      update,
      { new: true, select: '-password' }
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'Rate limits updated', user });
  } catch (error) {
    console.error('Update limits error:', error);
    res.status(500).json({ error: 'Failed to update limits' });
  }
});

/**
 * POST /api/admin/reset
 * Reset rate limit for a specific key
 */
router.post('/reset', adminAuth, [
  body('route').isString(),
  body('identifier').isString(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { route, identifier } = req.body;
    const key = rateLimiter.buildKey(route, identifier);

    await rateLimiter.reset(key);

    res.json({ message: 'Rate limit reset successfully', key });
  } catch (error) {
    console.error('Reset error:', error);
    res.status(500).json({ error: 'Failed to reset rate limit' });
  }
});

/**
 * GET /api/admin/users
 * List users with pagination
 */
router.get('/users', adminAuth, [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('tier').optional().isIn(['anonymous', 'standard', 'premium', 'admin']),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '20', 10);
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.tier) {
      query.tier = req.query.tier;
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 })
        .lean(),
      User.countDocuments(query),
    ]);

    res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('List users error:', error);
    res.status(500).json({ error: 'Failed to list users' });
  }
});

/**
 * GET /api/admin/config
 * Get current rate limit configuration
 */
router.get('/config', adminAuth, (req, res) => {
  res.json({
    rateLimit: {
      enabled: config.rateLimit.enabled,
      default: config.rateLimit.default,
      routes: config.rateLimit.routes,
      tiers: config.rateLimit.tiers,
    },
  });
});

/**
 * GET /api/admin/metrics
 * Get Prometheus metrics
 */
router.get('/metrics', adminAuth, async (req, res) => {
  try {
    const metrics = await metricsService.getMetrics();
    res.set('Content-Type', metricsService.register.contentType);
    res.send(metrics);
  } catch (error) {
    console.error('Metrics error:', error);
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

module.exports = router;
