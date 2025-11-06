const RateLimitEvent = require('../models/RateLimitEvent');
const config = require('../config/config');
const { logger, getLogger } = require('../utils/logger');

/**
 * Audit service for logging rate limit events
 */
class AuditService {
  constructor() {
    this.sampleRate = config.rateLimit.audit.sampleRate;
    this.logThrottles = config.rateLimit.audit.logThrottles;
    this.logAllows = config.rateLimit.audit.logAllows;
  }

  /**
   * Decide if this event should be sampled
   * @param {string} eventType - Type of event
   * @returns {boolean}
   */
  shouldSample(eventType) {
    // Always log throttles/rejections
    if (eventType === 'throttled' || eventType === 'rejected') {
      return this.logThrottles;
    }
    
    // Sample allowed events based on rate
    if (eventType === 'allowed') {
      return this.logAllows && Math.random() < this.sampleRate;
    }
    
    return false;
  }

  /**
   * Log rate limit event to MongoDB
   * @param {Object} params - Event parameters
   */
  async logEvent({
    correlationId,
    eventType,
    identity,
    route,
    method,
    rateLimit,
    metadata = {},
  }) {
    try {
      // Check if we should sample this event
      if (!this.shouldSample(eventType)) {
        return;
      }

      const event = new RateLimitEvent({
        correlationId,
        eventType,
        identifier: {
          userId: identity.userId,
          ip: identity.ip,
          apiKey: identity.apiKey ? '***' : undefined, // Mask API key
        },
        route,
        method,
        rateLimit: {
          limit: rateLimit.limit,
          remaining: rateLimit.remaining,
          reset: rateLimit.reset,
          retryAfter: rateLimit.retryAfter,
        },
        metadata: {
          userAgent: metadata.userAgent,
          tier: identity.tier,
          windowMs: metadata.windowMs,
        },
      });

      // Save asynchronously without blocking
      event.save().catch(err => {
        logger.error('Failed to save rate limit event:', err);
      });

      // Also log to Winston for immediate visibility
      const logData = {
        correlationId,
        eventType,
        route,
        method,
        userId: identity.userId,
        ip: identity.ip,
        tier: identity.tier,
        remaining: rateLimit.remaining,
        limit: rateLimit.limit,
      };

      if (eventType === 'throttled') {
        getLogger(correlationId).warn('Rate limit exceeded', logData);
      } else {
        getLogger(correlationId).info('Rate limit check', logData);
      }
    } catch (error) {
      logger.error('Error in audit logging:', error);
    }
  }

  /**
   * Get rate limit statistics
   * @param {Object} filters - Query filters
   * @returns {Promise<Object>}
   */
  async getStatistics(filters = {}) {
    try {
      const query = {};
      
      if (filters.userId) {
        query['identifier.userId'] = filters.userId;
      }
      
      if (filters.ip) {
        query['identifier.ip'] = filters.ip;
      }
      
      if (filters.route) {
        query.route = filters.route;
      }
      
      if (filters.eventType) {
        query.eventType = filters.eventType;
      }
      
      if (filters.startDate || filters.endDate) {
        query.timestamp = {};
        if (filters.startDate) {
          query.timestamp.$gte = new Date(filters.startDate);
        }
        if (filters.endDate) {
          query.timestamp.$lte = new Date(filters.endDate);
        }
      }

      const [totalEvents, throttledCount, allowedCount, recentEvents] = await Promise.all([
        RateLimitEvent.countDocuments(query),
        RateLimitEvent.countDocuments({ ...query, eventType: 'throttled' }),
        RateLimitEvent.countDocuments({ ...query, eventType: 'allowed' }),
        RateLimitEvent.find(query)
          .sort({ timestamp: -1 })
          .limit(100)
          .lean(),
      ]);

      // Aggregate by route
      const byRoute = await RateLimitEvent.aggregate([
        { $match: query },
        {
          $group: {
            _id: '$route',
            total: { $sum: 1 },
            throttled: {
              $sum: { $cond: [{ $eq: ['$eventType', 'throttled'] }, 1, 0] },
            },
            allowed: {
              $sum: { $cond: [{ $eq: ['$eventType', 'allowed'] }, 1, 0] },
            },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 10 },
      ]);

      // Aggregate by tier
      const byTier = await RateLimitEvent.aggregate([
        { $match: query },
        {
          $group: {
            _id: '$metadata.tier',
            total: { $sum: 1 },
            throttled: {
              $sum: { $cond: [{ $eq: ['$eventType', 'throttled'] }, 1, 0] },
            },
          },
        },
        { $sort: { total: -1 } },
      ]);

      return {
        summary: {
          total: totalEvents,
          throttled: throttledCount,
          allowed: allowedCount,
          throttleRate: totalEvents > 0 ? (throttledCount / totalEvents * 100).toFixed(2) : 0,
        },
        byRoute,
        byTier,
        recentEvents: recentEvents.slice(0, 20), // Return top 20 most recent
      };
    } catch (error) {
      logger.error('Error getting statistics:', error);
      throw error;
    }
  }

  /**
   * Clean up old events (manual cleanup if not using TTL index)
   * @param {number} daysToKeep - Number of days to keep
   */
  async cleanup(daysToKeep = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const result = await RateLimitEvent.deleteMany({
        timestamp: { $lt: cutoffDate },
      });

      logger.info(`Cleaned up ${result.deletedCount} old rate limit events`);
      return result.deletedCount;
    } catch (error) {
      logger.error('Error cleaning up events:', error);
      throw error;
    }
  }
}

const auditService = new AuditService();

module.exports = auditService;
