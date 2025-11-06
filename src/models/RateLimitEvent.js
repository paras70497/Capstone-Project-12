const mongoose = require('mongoose');

const rateLimitEventSchema = new mongoose.Schema({
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
  correlationId: {
    type: String,
    required: true,
  },
  eventType: {
    type: String,
    enum: ['allowed', 'throttled', 'rejected'],
    required: true,
    index: true,
  },
  identifier: {
    userId: String,
    ip: String,
    apiKey: String,
  },
  route: {
    type: String,
    required: true,
    index: true,
  },
  method: {
    type: String,
    required: true,
  },
  rateLimit: {
    limit: Number,
    remaining: Number,
    reset: Date,
    retryAfter: Number,
  },
  metadata: {
    userAgent: String,
    tier: String,
    windowMs: Number,
  },
}, {
  timestamps: true,
  collection: 'rate_limit_events',
});

// Index for efficient querying
rateLimitEventSchema.index({ timestamp: -1, eventType: 1 });
rateLimitEventSchema.index({ 'identifier.userId': 1, timestamp: -1 });
rateLimitEventSchema.index({ 'identifier.ip': 1, timestamp: -1 });

// TTL index to auto-delete old records (optional, keeps last 30 days)
rateLimitEventSchema.index({ timestamp: 1 }, { expireAfterSeconds: 2592000 });

const RateLimitEvent = mongoose.model('RateLimitEvent', rateLimitEventSchema);

module.exports = RateLimitEvent;
