const jwt = require('jsonwebtoken');
const config = require('../config/config');
const { logger } = require('../utils/logger');
const User = require('../models/User');

/**
 * Extract client IP address from request
 * @param {Object} req - Express request object
 * @returns {string} - Client IP address
 */
function getClientIp(req) {
  // Check for proxy headers first
  const xForwardedFor = req.headers['x-forwarded-for'];
  if (xForwardedFor) {
    // x-forwarded-for can contain multiple IPs, take the first one
    return xForwardedFor.split(',')[0].trim();
  }
  
  const xRealIp = req.headers['x-real-ip'];
  if (xRealIp) {
    return xRealIp;
  }
  
  // Fallback to direct connection IP
  return req.ip || req.connection.remoteAddress || 'unknown';
}

/**
 * Extract user identity from JWT token
 * @param {string} token - JWT token
 * @returns {Object|null} - Decoded user data or null
 */
function extractUserFromToken(token) {
  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    return {
      userId: decoded.sub || decoded.userId || decoded.id,
      username: decoded.username,
      email: decoded.email,
      tier: decoded.tier || 'standard',
    };
  } catch (error) {
    logger.debug('Invalid JWT token:', error.message);
    return null;
  }
}

/**
 * Extract user identity from API key
 * @param {string} apiKey - API key
 * @returns {Object|null} - User data or null
 */
async function extractUserFromApiKey(apiKey) {
  try {
    const user = await User.findOne({ apiKey, isActive: true }).lean();
    if (!user) {
      return null;
    }
    
    return {
      userId: user._id.toString(),
      username: user.username,
      email: user.email,
      tier: user.tier,
      apiKey: true,
    };
  } catch (error) {
    logger.error('Error fetching user by API key:', error);
    return null;
  }
}

/**
 * Main identity derivation function
 * Extracts user identity from JWT, API key, or falls back to IP
 * @param {Object} req - Express request object
 * @returns {Object} - Identity object with userId, tier, and identifier
 */
async function deriveIdentity(req) {
  const ip = getClientIp(req);
  let identity = {
    ip,
    tier: 'anonymous',
    identifier: ip,
    identifierType: 'ip',
  };

  // 1. Try to extract from Authorization header (JWT)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const user = extractUserFromToken(token);
    
    if (user) {
      identity = {
        ...identity,
        userId: user.userId,
        username: user.username,
        email: user.email,
        tier: user.tier,
        identifier: user.userId,
        identifierType: 'userId',
      };
      
      // Attach user to request for downstream use
      req.user = user;
      return identity;
    }
  }

  // 2. Try to extract from API key header
  const apiKey = req.headers['x-api-key'];
  if (apiKey) {
    const user = await extractUserFromApiKey(apiKey);
    
    if (user) {
      identity = {
        ...identity,
        userId: user.userId,
        username: user.username,
        email: user.email,
        tier: user.tier,
        identifier: user.userId,
        identifierType: 'apiKey',
        apiKey: true,
      };
      
      req.user = user;
      return identity;
    }
  }

  // 3. Try to get from session (if session middleware is used)
  if (req.session && req.session.userId) {
    identity = {
      ...identity,
      userId: req.session.userId,
      tier: req.session.tier || 'standard',
      identifier: req.session.userId,
      identifierType: 'session',
    };
    return identity;
  }

  // 4. Fallback to IP-based identification
  return identity;
}

/**
 * Check if identifier is exempt from rate limiting
 * @param {Object} identity - Identity object
 * @returns {boolean}
 */
async function isExempt(identity) {
  // Check configuration exemptions
  if (identity.userId && config.rateLimit.exemptions.users.includes(identity.userId)) {
    return true;
  }
  
  if (identity.ip && config.rateLimit.exemptions.ips.includes(identity.ip)) {
    return true;
  }
  
  if (identity.apiKey && config.rateLimit.exemptions.apiKeys.includes(identity.apiKey)) {
    return true;
  }

  // Check database for user-specific exemption
  if (identity.userId) {
    try {
      const user = await User.findById(identity.userId).select('rateLimitExempt').lean();
      if (user && user.rateLimitExempt) {
        return true;
      }
    } catch (error) {
      logger.error('Error checking user exemption:', error);
    }
  }

  // Admin tier is always exempt
  if (identity.tier === 'admin') {
    return true;
  }

  return false;
}

/**
 * Get rate limit policy for identity
 * @param {Object} identity - Identity object
 * @param {string} route - API route
 * @returns {Object} - Rate limit policy
 */
async function getRateLimitPolicy(identity, route) {
  // Check for route-specific policy
  if (config.rateLimit.routes[route]) {
    return config.rateLimit.routes[route];
  }

  // Check for user-specific custom limits
  if (identity.userId) {
    try {
      const user = await User.findById(identity.userId)
        .select('customRateLimits tier')
        .lean();
      
      if (user && user.customRateLimits) {
        return {
          points: user.customRateLimits.points,
          duration: user.customRateLimits.duration,
          blockDuration: 60,
          burstAllowance: Math.floor(user.customRateLimits.points * 0.1),
        };
      }
    } catch (error) {
      logger.error('Error fetching user rate limits:', error);
    }
  }

  // Use tier-based policy
  const tierPolicy = config.rateLimit.tiers[identity.tier];
  if (tierPolicy) {
    return {
      points: tierPolicy.points,
      duration: tierPolicy.duration,
      blockDuration: config.rateLimit.default.blockDuration,
      burstAllowance: config.rateLimit.default.burstAllowance,
    };
  }

  // Fallback to default policy
  return config.rateLimit.default;
}

module.exports = {
  getClientIp,
  extractUserFromToken,
  extractUserFromApiKey,
  deriveIdentity,
  isExempt,
  getRateLimitPolicy,
};
