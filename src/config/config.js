require('dotenv').config();

module.exports = {
  server: {
    port: process.env.PORT || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
  },
  
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
    clusterMode: process.env.REDIS_CLUSTER_MODE === 'true',
    retryStrategy(times) {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
    maxRetriesPerRequest: 3,
  },
  
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/ratelimiter',
    dbName: process.env.MONGO_DB_NAME || 'ratelimiter',
    options: {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    },
  },
  
  jwt: {
    secret: process.env.JWT_SECRET || 'default-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },
  
  rateLimit: {
    enabled: process.env.RATE_LIMIT_ENABLED !== 'false',
    
    // Default global policy
    default: {
      points: parseInt(process.env.DEFAULT_RATE_LIMIT || '100', 10),
      duration: parseInt(process.env.DEFAULT_WINDOW_MS || '60000', 10), // 1 minute
      blockDuration: 60, // seconds
      burstAllowance: parseInt(process.env.BURST_ALLOWANCE || '10', 10),
    },
    
    // Per-route policies (can override defaults)
    routes: {
      '/api/auth/login': {
        points: 5,
        duration: 60000, // 1 minute
        blockDuration: 300, // 5 minutes
        burstAllowance: 2,
      },
      '/api/auth/register': {
        points: 3,
        duration: 60000,
        blockDuration: 600, // 10 minutes
        burstAllowance: 1,
      },
      '/api/test/heavy': {
        points: 20,
        duration: 60000,
        blockDuration: 120,
        burstAllowance: 5,
      },
      '/api/heavy/compute': {
        points: 10,
        duration: 60000,
        blockDuration: 120,
        burstAllowance: 2,
      },
      '/api/data/upload': {
        points: 20,
        duration: 60000,
        blockDuration: 180,
        burstAllowance: 5,
      },
    },
    
    // Per-tier policies
    tiers: {
      anonymous: {
        points: 50,
        duration: 60000,
      },
      standard: {
        points: 100,
        duration: 60000,
      },
      premium: {
        points: 500,
        duration: 60000,
      },
      admin: {
        points: 10000,
        duration: 60000,
      },
    },
    
    // Exemptions (users/IPs that bypass rate limiting)
    exemptions: {
      users: [],
      ips: [], // Removed localhost exemption for testing
      apiKeys: [],
    },
    
    // Audit logging
    audit: {
      sampleRate: parseFloat(process.env.SAMPLE_RATE || '0.1'), // 10% sampling
      logThrottles: true,
      logAllows: false, // Only log sampled allows
    },
  },
  
  admin: {
    apiKey: process.env.ADMIN_API_KEY || 'admin-secret-key',
  },
  
  monitoring: {
    enabled: process.env.ENABLE_METRICS === 'true',
    port: parseInt(process.env.METRICS_PORT || '9090', 10),
  },
  
  circuitBreaker: {
    redisTimeout: parseInt(process.env.REDIS_TIMEOUT_MS || '1000', 10),
    maxFailures: parseInt(process.env.MAX_REDIS_FAILURES || '5', 10),
    resetTimeout: parseInt(process.env.CIRCUIT_BREAKER_RESET_MS || '30000', 10),
  },
  
  security: {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
      credentials: true,
      exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset', 'Retry-After'],
    },
  },
};
