const express = require('express');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

/**
 * GET /api/test/light
 * Light endpoint with standard rate limit
 */
router.get('/light', async (req, res) => {
  // Debug: Log what headers are being set
  console.log('Rate Limit Info:', req.rateLimit);
  console.log('Response Headers:', res.getHeaders());
  
  res.json({
    message: 'Light endpoint response',
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * GET /api/test/standard
 * Standard endpoint
 */
router.get('/standard', async (req, res) => {
  res.json({
    message: 'Standard endpoint response',
    timestamp: new Date(),
    user: req.user || null,
    rateLimit: req.rateLimit,
  });
});

/**
 * POST /api/test/echo
 * Echo endpoint that returns request body
 */
router.post('/echo', async (req, res) => {
  res.json({
    message: 'Echo response',
    body: req.body,
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * GET /api/test/heavy
 * Heavy computation endpoint (simulated)
 */
router.get('/heavy', async (req, res) => {
  // Simulate heavy computation
  const iterations = 1000000;
  let result = 0;
  for (let i = 0; i < iterations; i++) {
    result += Math.sqrt(i);
  }

  res.json({
    message: 'Heavy computation completed',
    result: result.toFixed(2),
    iterations,
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * POST /api/test/upload
 * Simulated file upload endpoint
 */
router.post('/upload', async (req, res) => {
  // Simulate file processing delay
  await new Promise(resolve => setTimeout(resolve, 100));

  res.json({
    message: 'Upload processed',
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * GET /api/test/burst
 * Endpoint to test burst allowance
 */
router.get('/burst', async (req, res) => {
  res.json({
    message: 'Burst test endpoint',
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * GET /api/test/async
 * Async endpoint with delay
 */
router.get('/async', async (req, res) => {
  const delay = parseInt(req.query.delay || '500', 10);
  await new Promise(resolve => setTimeout(resolve, Math.min(delay, 5000)));

  res.json({
    message: 'Async operation completed',
    delay,
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * GET /api/test/random
 * Random response endpoint
 */
router.get('/random', async (req, res) => {
  const randomValue = Math.random();
  
  res.json({
    message: 'Random value generated',
    value: randomValue,
    timestamp: new Date(),
    rateLimit: req.rateLimit,
  });
});

/**
 * GET /api/test/info
 * Request information endpoint
 */
router.get('/info', async (req, res) => {
  res.json({
    message: 'Request information',
    ip: req.ip,
    method: req.method,
    path: req.path,
    headers: {
      userAgent: req.get('user-agent'),
      contentType: req.get('content-type'),
    },
    user: req.user || null,
    rateLimit: req.rateLimit,
    timestamp: new Date(),
  });
});

module.exports = router;
