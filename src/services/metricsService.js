const client = require('prom-client');
const config = require('../config/config');

// Create a Registry
const register = new client.Registry();

// Add default metrics
client.collectDefaultMetrics({ register });

// Custom metrics for rate limiting
const rateLimitAllowCounter = new client.Counter({
  name: 'rate_limit_allow_total',
  help: 'Total number of allowed requests',
  labelNames: ['route', 'tier', 'method'],
  registers: [register],
});

const rateLimitDenyCounter = new client.Counter({
  name: 'rate_limit_deny_total',
  help: 'Total number of denied/throttled requests',
  labelNames: ['route', 'tier', 'method'],
  registers: [register],
});

const rateLimitCheckDuration = new client.Histogram({
  name: 'rate_limit_check_duration_ms',
  help: 'Duration of rate limit checks in milliseconds',
  labelNames: ['route', 'algorithm'],
  buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000],
  registers: [register],
});

const rateLimitRemainingGauge = new client.Gauge({
  name: 'rate_limit_remaining',
  help: 'Remaining rate limit quota',
  labelNames: ['route', 'identifier'],
  registers: [register],
});

const redisOperationCounter = new client.Counter({
  name: 'redis_operations_total',
  help: 'Total number of Redis operations',
  labelNames: ['operation', 'status'],
  registers: [register],
});

const redisOperationDuration = new client.Histogram({
  name: 'redis_operation_duration_ms',
  help: 'Duration of Redis operations in milliseconds',
  labelNames: ['operation'],
  buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000],
  registers: [register],
});

const apiRequestDuration = new client.Histogram({
  name: 'api_request_duration_ms',
  help: 'API request duration in milliseconds',
  labelNames: ['route', 'method', 'status'],
  buckets: [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
  registers: [register],
});

const apiRequestCounter = new client.Counter({
  name: 'api_requests_total',
  help: 'Total number of API requests',
  labelNames: ['route', 'method', 'status'],
  registers: [register],
});

class MetricsService {
  constructor() {
    this.register = register;
  }

  /**
   * Record allowed rate limit check
   */
  recordAllow(route, tier, method) {
    rateLimitAllowCounter.inc({ route, tier, method });
  }

  /**
   * Record denied rate limit check
   */
  recordDeny(route, tier, method) {
    rateLimitDenyCounter.inc({ route, tier, method });
  }

  /**
   * Record rate limit check duration
   */
  recordCheckDuration(route, algorithm, duration) {
    rateLimitCheckDuration.observe({ route, algorithm }, duration);
  }

  /**
   * Update remaining rate limit gauge
   */
  updateRemaining(route, identifier, remaining) {
    rateLimitRemainingGauge.set({ route, identifier }, remaining);
  }

  /**
   * Record Redis operation
   */
  recordRedisOperation(operation, status, duration = null) {
    redisOperationCounter.inc({ operation, status });
    if (duration !== null) {
      redisOperationDuration.observe({ operation }, duration);
    }
  }

  /**
   * Record API request
   */
  recordApiRequest(route, method, status, duration) {
    apiRequestCounter.inc({ route, method, status: status.toString() });
    apiRequestDuration.observe({ route, method, status: status.toString() }, duration);
  }

  /**
   * Get metrics in Prometheus format
   */
  async getMetrics() {
    return await this.register.metrics();
  }

  /**
   * Get metrics as JSON
   */
  async getMetricsJSON() {
    const metrics = await this.register.getMetricsAsJSON();
    return metrics;
  }

  /**
   * Middleware to track API metrics
   */
  trackApiMetrics() {
    return (req, res, next) => {
      const start = Date.now();
      
      // Capture the original end function
      const originalEnd = res.end;
      
      res.end = function(...args) {
        const duration = Date.now() - start;
        const route = req.route ? req.route.path : req.path;
        
        metricsService.recordApiRequest(
          route,
          req.method,
          res.statusCode,
          duration
        );
        
        // Call the original end function
        originalEnd.apply(res, args);
      };
      
      next();
    };
  }
}

const metricsService = new MetricsService();

module.exports = metricsService;
