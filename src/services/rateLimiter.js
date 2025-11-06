const redisClient = require('../db/redis');
const config = require('../config/config');
const { logger } = require('../utils/logger');

// Lua script for sliding window rate limiting (atomic operation)
const slidingWindowLuaScript = `
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local weight = tonumber(ARGV[3])
local now = tonumber(ARGV[4])

-- Remove old entries outside the window
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)

-- Count current entries
local current = redis.call('ZCARD', key)

if current < limit then
    -- Add new entry with current timestamp as score
    redis.call('ZADD', key, now, now .. ':' .. math.random())
    redis.call('PEXPIRE', key, window)
    return {1, limit - current - 1, window}
else
    -- Get oldest entry to calculate reset time
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local resetTime = 0
    if #oldest > 0 then
        resetTime = tonumber(oldest[2]) + window - now
    end
    return {0, 0, resetTime}
end
`;

// Lua script for token bucket with burst
const tokenBucketLuaScript = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local burst = tonumber(ARGV[3])
local now = tonumber(ARGV[4])
local requested = tonumber(ARGV[5])

local bucketKey = key .. ':bucket'
local lastRefillKey = key .. ':lastRefill'

-- Get current tokens and last refill time
local tokens = tonumber(redis.call('GET', bucketKey))
local lastRefill = tonumber(redis.call('GET', lastRefillKey))

if tokens == nil then
    tokens = capacity + burst
    lastRefill = now
end

-- Calculate tokens to add based on time elapsed
local elapsedMs = now - lastRefill
local tokensToAdd = math.floor((elapsedMs / 1000) * refillRate)

if tokensToAdd > 0 then
    tokens = math.min(capacity + burst, tokens + tokensToAdd)
    lastRefill = now
end

-- Check if we have enough tokens
if tokens >= requested then
    tokens = tokens - requested
    redis.call('SET', bucketKey, tokens)
    redis.call('SET', lastRefillKey, lastRefill)
    redis.call('EXPIRE', bucketKey, 3600)
    redis.call('EXPIRE', lastRefillKey, 3600)
    
    local resetTime = math.ceil((capacity - tokens) / refillRate * 1000)
    return {1, tokens, resetTime}
else
    local resetTime = math.ceil((requested - tokens) / refillRate * 1000)
    return {0, tokens, resetTime}
end
`;

class RateLimiter {
  constructor() {
    this.redis = null;
    this.slidingWindowSha = null;
    this.tokenBucketSha = null;
    this.fallbackMode = false;
  }

  async initialize() {
    try {
      this.redis = redisClient.getClient();
      
      // Load Lua scripts
      this.slidingWindowSha = await this.redis.script('LOAD', slidingWindowLuaScript);
      this.tokenBucketSha = await this.redis.script('LOAD', tokenBucketLuaScript);
      
      logger.info('Rate limiter initialized with Lua scripts');
    } catch (error) {
      logger.error('Failed to initialize rate limiter:', error);
      this.fallbackMode = true;
    }
  }

  /**
   * Check rate limit using sliding window algorithm
   * @param {string} key - Redis key for this rate limit
   * @param {number} limit - Maximum requests allowed
   * @param {number} windowMs - Time window in milliseconds
   * @returns {Object} - { allowed: boolean, remaining: number, resetMs: number }
   */
  async checkSlidingWindow(key, limit, windowMs) {
    try {
      if (this.fallbackMode || redisClient.isCircuitOpen()) {
        return this.fallbackAllow(limit);
      }

      const now = Date.now();
      const result = await this.redis.evalsha(
        this.slidingWindowSha,
        1,
        key,
        limit,
        windowMs,
        1, // weight
        now
      );

      return {
        allowed: result[0] === 1,
        remaining: result[1],
        resetMs: result[2],
        reset: new Date(now + result[2]),
      };
    } catch (error) {
      logger.error('Sliding window check failed:', error);
      return this.fallbackAllow(limit);
    }
  }

  /**
   * Check rate limit using token bucket algorithm
   * @param {string} key - Redis key for this rate limit
   * @param {number} capacity - Bucket capacity
   * @param {number} refillRate - Tokens per second
   * @param {number} burst - Burst allowance
   * @returns {Object} - { allowed: boolean, remaining: number, resetMs: number }
   */
  async checkTokenBucket(key, capacity, refillRate, burst) {
    try {
      if (this.fallbackMode || redisClient.isCircuitOpen()) {
        return this.fallbackAllow(capacity);
      }

      const now = Date.now();
      const result = await this.redis.evalsha(
        this.tokenBucketSha,
        1,
        key,
        capacity,
        refillRate,
        burst,
        now,
        1 // tokens requested
      );

      return {
        allowed: result[0] === 1,
        remaining: Math.floor(result[1]),
        resetMs: result[2],
        reset: new Date(now + result[2]),
      };
    } catch (error) {
      logger.error('Token bucket check failed:', error);
      return this.fallbackAllow(capacity);
    }
  }

  /**
   * Simple increment-based rate limiting (fallback or simple cases)
   * @param {string} key - Redis key
   * @param {number} limit - Request limit
   * @param {number} windowMs - Time window
   * @returns {Object}
   */
  async checkSimple(key, limit, windowMs) {
    try {
      if (this.fallbackMode || redisClient.isCircuitOpen()) {
        return this.fallbackAllow(limit);
      }

      const multi = this.redis.multi();
      multi.incr(key);
      multi.pttl(key);
      
      const results = await multi.exec();
      
      const count = results[0][1];
      let ttl = results[1][1];

      // Set expiry if this is a new key
      if (ttl === -1) {
        await this.redis.pexpire(key, windowMs);
        ttl = windowMs;
      }

      const allowed = count <= limit;
      const remaining = Math.max(0, limit - count);

      return {
        allowed,
        remaining,
        resetMs: ttl,
        reset: new Date(Date.now() + ttl),
      };
    } catch (error) {
      logger.error('Simple rate limit check failed:', error);
      return this.fallbackAllow(limit);
    }
  }

  /**
   * Get current usage without incrementing
   * @param {string} key - Redis key
   * @param {number} limit - Request limit
   * @returns {Object}
   */
  async getUsage(key, limit) {
    try {
      if (this.fallbackMode || redisClient.isCircuitOpen()) {
        return { count: 0, remaining: limit, ttl: 60000 };
      }

      const [count, ttl] = await Promise.all([
        this.redis.get(key),
        this.redis.pttl(key),
      ]);

      const currentCount = parseInt(count || '0', 10);
      const remaining = Math.max(0, limit - currentCount);

      return {
        count: currentCount,
        remaining,
        ttl: ttl > 0 ? ttl : 0,
      };
    } catch (error) {
      logger.error('Get usage failed:', error);
      return { count: 0, remaining: limit, ttl: 60000 };
    }
  }

  /**
   * Reset rate limit for a specific key
   * @param {string} key - Redis key to reset
   */
  async reset(key) {
    try {
      if (!this.fallbackMode && !redisClient.isCircuitOpen()) {
        await this.redis.del(key);
        // Also delete related keys for token bucket
        await this.redis.del(`${key}:bucket`, `${key}:lastRefill`);
      }
    } catch (error) {
      logger.error('Reset failed:', error);
    }
  }

  /**
   * Fallback behavior when Redis is unavailable
   * @param {number} limit
   * @returns {Object}
   */
  fallbackAllow(limit) {
    logger.warn('Rate limiter in fallback mode - allowing request');
    return {
      allowed: true,
      remaining: limit,
      resetMs: 60000,
      reset: new Date(Date.now() + 60000),
      fallback: true,
    };
  }

  /**
   * Build Redis key for rate limiting
   * @param {string} route - API route
   * @param {string} identifier - User ID, IP, or API key
   * @returns {string}
   */
  buildKey(route, identifier) {
    const sanitizedRoute = route.replace(/\//g, ':');
    return `ratelimit:${sanitizedRoute}:${identifier}`;
  }
}

const rateLimiter = new RateLimiter();

module.exports = rateLimiter;
