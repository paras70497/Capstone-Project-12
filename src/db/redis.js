const Redis = require('ioredis');
const config = require('../config/config');
const { logger } = require('../utils/logger');

class RedisClient {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.failureCount = 0;
    this.circuitOpen = false;
    this.lastFailureTime = null;
  }

  async connect() {
    try {
      const redisConfig = {
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        db: config.redis.db,
        retryStrategy: config.redis.retryStrategy,
        maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
        enableReadyCheck: true,
        lazyConnect: false,
      };

      this.client = new Redis(redisConfig);

      this.client.on('connect', () => {
        logger.info('Redis client connected');
        this.isConnected = true;
        this.failureCount = 0;
        this.circuitOpen = false;
      });

      this.client.on('ready', () => {
        logger.info('Redis client ready');
      });

      this.client.on('error', (err) => {
        logger.error('Redis error:', err);
        this.handleFailure();
      });

      this.client.on('close', () => {
        logger.warn('Redis connection closed');
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        logger.info('Redis client reconnecting...');
      });

      // Wait for connection
      await this.client.ping();
      logger.info('Redis connection established successfully');
      
      return this.client;
    } catch (error) {
      logger.error('Failed to connect to Redis:', error);
      this.handleFailure();
      throw error;
    }
  }

  handleFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= config.circuitBreaker.maxFailures) {
      this.circuitOpen = true;
      logger.error(`Circuit breaker opened after ${this.failureCount} failures`);
      
      // Auto-reset after timeout
      setTimeout(() => {
        logger.info('Attempting to close circuit breaker');
        this.failureCount = 0;
        this.circuitOpen = false;
      }, config.circuitBreaker.resetTimeout);
    }
  }

  isCircuitOpen() {
    return this.circuitOpen;
  }

  getClient() {
    if (this.circuitOpen) {
      throw new Error('Circuit breaker is open - Redis unavailable');
    }
    return this.client;
  }

  async disconnect() {
    if (this.client) {
      await this.client.quit();
      logger.info('Redis client disconnected');
    }
  }

  // Health check
  async healthCheck() {
    try {
      if (this.circuitOpen) {
        return { healthy: false, reason: 'circuit_breaker_open' };
      }
      
      await this.client.ping();
      return { healthy: true };
    } catch (error) {
      return { healthy: false, reason: error.message };
    }
  }
}

// Singleton instance
const redisClient = new RedisClient();

module.exports = redisClient;
