const rateLimiter = require('../services/rateLimiter');
const identityService = require('../services/identityService');
const auditService = require('../services/auditService');
const config = require('../config/config');
const { getLogger } = require('../utils/logger');

/**
 * Rate limiting middleware factory
 * @param {Object} options - Middleware options
 * @returns {Function} - Express middleware
 */
function rateLimitMiddleware(options = {}) {
  const {
    algorithm = 'sliding-window', // 'sliding-window', 'token-bucket', or 'simple'
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    keyGenerator = null, // Custom key generator function
  } = options;

  return async (req, res, next) => {
    // Skip if rate limiting is disabled
    if (!config.rateLimit.enabled) {
      console.log('⚠️ Rate limiting is DISABLED');
      return next();
    }

    const startTime = Date.now();
    const correlationId = req.correlationId;
    const log = getLogger(correlationId);

    try {
      console.log('🔍 Rate limit check starting for:', req.method, req.path);
      
      // Derive identity from request
      const identity = await identityService.deriveIdentity(req);
      console.log('👤 Identity derived:', identity.type, identity.identifier);
      
      // Check if exempt
      const exempt = await identityService.isExempt(identity);
      if (exempt) {
        log.debug('Request exempt from rate limiting', { identity });
        return next();
      }

      // Get rate limit policy
      const route = req.route ? req.route.path : req.path;
      const policy = await identityService.getRateLimitPolicy(identity, route);

      // Build Redis key
      const key = keyGenerator
        ? keyGenerator(req, identity)
        : rateLimiter.buildKey(route, identity.identifier);

      // Check rate limit based on algorithm
      let result;
      switch (algorithm) {
        case 'token-bucket':
          const refillRate = policy.points / (policy.duration / 1000);
          result = await rateLimiter.checkTokenBucket(
            key,
            policy.points,
            refillRate,
            policy.burstAllowance
          );
          break;
        
        case 'simple':
          result = await rateLimiter.checkSimple(key, policy.points, policy.duration);
          break;
        
        case 'sliding-window':
        default:
          result = await rateLimiter.checkSlidingWindow(key, policy.points, policy.duration);
          break;
      }

      // Set rate limit headers
      console.log('📊 Rate limit result:', {
        limit: policy.points,
        remaining: result.remaining,
        allowed: result.allowed,
        reset: result.reset
      });
      
      setRateLimitHeaders(res, {
        limit: policy.points,
        remaining: result.remaining,
        reset: result.reset,
        resetMs: result.resetMs,
      });

      // Handle rate limit exceeded
      if (!result.allowed) {
        console.log('🚫 RATE LIMIT EXCEEDED - Blocking request');
        const retryAfter = Math.ceil(result.resetMs / 1000);
        
        res.set('Retry-After', retryAfter.toString());
        
        // Log throttle event
        await auditService.logEvent({
          correlationId,
          eventType: 'throttled',
          identity,
          route,
          method: req.method,
          rateLimit: {
            limit: policy.points,
            remaining: result.remaining,
            reset: result.reset,
            retryAfter,
          },
          metadata: {
            userAgent: req.get('user-agent'),
            windowMs: policy.duration,
          },
        });

        log.warn('Rate limit exceeded', {
          identity: identity.identifier,
          route,
          remaining: result.remaining,
          retryAfter,
        });

        return res.status(429).json({
          error: 'Too Many Requests',
          message: `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
          retryAfter,
          limit: policy.points,
          remaining: result.remaining,
          reset: result.reset,
        });
      }

      // Log allowed event (sampled)
      await auditService.logEvent({
        correlationId,
        eventType: 'allowed',
        identity,
        route,
        method: req.method,
        rateLimit: {
          limit: policy.points,
          remaining: result.remaining,
          reset: result.reset,
        },
        metadata: {
          userAgent: req.get('user-agent'),
          windowMs: policy.duration,
        },
      });

      // Track timing
      const duration = Date.now() - startTime;
      if (duration > 100) {
        log.warn('Slow rate limit check', { duration, key });
      }

      // Attach rate limit info to request for downstream use
      req.rateLimit = {
        limit: policy.points,
        remaining: result.remaining,
        reset: result.reset,
      };

      next();
    } catch (error) {
      log.error('Rate limiting middleware error:', error);
      
      // Fail open - allow request if rate limiting fails
      next();
    }
  };
}

/**
 * Set standard rate limit headers on response
 * @param {Object} res - Express response object
 * @param {Object} info - Rate limit info
 */
function setRateLimitHeaders(res, info) {
  res.set({
    'X-RateLimit-Limit': info.limit.toString(),
    'X-RateLimit-Remaining': Math.max(0, info.remaining).toString(),
    'X-RateLimit-Reset': Math.floor(info.reset.getTime() / 1000).toString(),
  });
}

/**
 * Create route-specific rate limiter
 * @param {Object} overrides - Override default config
 * @returns {Function}
 */
function createRateLimiter(overrides = {}) {
  return rateLimitMiddleware(overrides);
}

/**
 * Global rate limiter with default settings
 */
const globalRateLimiter = rateLimitMiddleware({
  algorithm: 'sliding-window',
});

/**
 * Strict rate limiter for sensitive endpoints
 */
const strictRateLimiter = rateLimitMiddleware({
  algorithm: 'token-bucket',
});

module.exports = {
  rateLimitMiddleware,
  createRateLimiter,
  globalRateLimiter,
  strictRateLimiter,
  setRateLimitHeaders,
};
