# Redis-Backed API Rate Limiter

A comprehensive, production-ready API rate limiting system built with Node.js, Express, Redis, and MongoDB. Features distributed rate limiting across multiple app instances, real-time monitoring, and a React client for testing and visualization.

## 🚀 Features

### Core Rate Limiting
- **Multiple Algorithms**: Sliding window and token bucket with burst allowance
- **Flexible Policies**: Per-user, per-route, and per-IP limiting
- **Atomic Operations**: Redis Lua scripts for race-condition-free checks
- **Distributed Ready**: Stateless design works across multiple app instances
- **Configurable Limits**: Global, route-specific, and tier-based policies

### Identity & Authentication
- **JWT Authentication**: Token-based user authentication
- **API Key Support**: Alternative authentication method
- **IP Fallback**: Anonymous users identified by IP address
- **Multi-Tier System**: Different limits for anonymous, standard, premium, and admin users

### HTTP Semantics
- **Standard Headers**: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`
- **429 Responses**: Proper `Too Many Requests` with `Retry-After` header
- **Correlation IDs**: Request tracking for debugging and monitoring

### Observability
- **Prometheus Metrics**: Request counts, latency percentiles, throttle rates
- **Structured Logging**: Winston-based logging with correlation IDs
- **MongoDB Audit Trail**: Sampled event storage for analytics
- **Admin Dashboard**: REST API for statistics and configuration

### Resilience
- **Circuit Breaker**: Automatic failover when Redis is unavailable
- **Graceful Degradation**: Fail-open strategy to maintain availability
- **Health Checks**: Redis and MongoDB health monitoring
- **Error Handling**: Comprehensive error recovery

### Client UI
- **React Dashboard**: Test rate limiting in real-time
- **Visual Feedback**: Charts showing quota consumption
- **Request History**: Track successful and throttled requests
- **Countdown Timers**: See when quota resets

## 📋 Prerequisites

- Node.js 16+ and npm
- Redis 6+ (local or cloud instance)
- MongoDB 4+ (Atlas or local)

## 🔧 Installation

### 1. Clone and Install Dependencies

```bash
cd "capstone project 12"

# Install server dependencies
npm install

# Install client dependencies
cd client
npm install
cd ..
```

### 2. Configure Environment

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Update the `.env` file with your MongoDB connection string:

```env
# Server Configuration
NODE_ENV=development
PORT=5000

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# MongoDB Configuration (UPDATE THIS)
MONGODB_URI=your-mongodb-atlas-connection-string
MONGO_DB_NAME=ratelimiter

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=24h

# Rate Limiting Configuration
RATE_LIMIT_ENABLED=true
DEFAULT_RATE_LIMIT=100
DEFAULT_WINDOW_MS=60000
BURST_ALLOWANCE=10
SAMPLE_RATE=0.1

# Admin Configuration
ADMIN_API_KEY=your-admin-secret-key

# Monitoring
ENABLE_METRICS=true
METRICS_PORT=9090
```

### 3. Start Redis

**Windows (using Redis for Windows):**
```powershell
# Download Redis from https://github.com/tporadowski/redis/releases
# Or use WSL
wsl redis-server
```

**Or use Docker:**
```powershell
docker run -d -p 6379:6379 redis:latest
```

### 4. Create logs directory

```powershell
New-Item -ItemType Directory -Force -Path logs
```

## 🎯 Running the Application

### Start the Server

```bash
# Development mode with auto-reload
npm run dev

# Production mode
npm start
```

Server will start on `http://localhost:5000`

### Start the React Client

```bash
cd client
npm start
```

Client will start on `http://localhost:3000`

## 🧪 Testing

### Run Integration Tests

```bash
npm test
```

### Run Concurrency Test

```bash
npm run test:concurrency
```

This simulates 200 concurrent requests to verify rate limiting under load.

## 📚 API Documentation

### Authentication Endpoints

#### Register User
```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "johndoe",
  "email": "john@example.com",
  "password": "password123"
}
```

Response:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "...",
    "username": "johndoe",
    "email": "john@example.com",
    "tier": "standard",
    "apiKey": "ak_..."
  }
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "password123"
}
```

### Test Endpoints

All test endpoints return rate limit headers and demonstrate throttling:

- `GET /api/test/light` - Standard rate limit
- `GET /api/test/standard` - Default endpoint
- `GET /api/test/heavy` - Resource-intensive (stricter limit)
- `GET /api/test/burst` - Test burst allowance
- `GET /api/test/async` - Async operation with delay
- `GET /api/test/random` - Random data generator
- `GET /api/test/info` - Request information

### Admin Endpoints

All admin endpoints require `X-Admin-Key` header.

#### Health Check
```http
GET /api/admin/health
X-Admin-Key: your-admin-secret-key
```

#### Get Statistics
```http
GET /api/admin/stats?startDate=2024-01-01&endDate=2024-12-31
X-Admin-Key: your-admin-secret-key
```

#### Update User Rate Limits
```http
POST /api/admin/limits
X-Admin-Key: your-admin-secret-key
Content-Type: application/json

{
  "userId": "user-id-here",
  "points": 500,
  "duration": 60000,
  "tier": "premium"
}
```

#### Reset Rate Limit
```http
POST /api/admin/reset
X-Admin-Key: your-admin-secret-key
Content-Type: application/json

{
  "route": "/api/test/light",
  "identifier": "user-id-or-ip"
}
```

### Rate Limit Headers

Every response includes:

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640000000
```

When throttled (429):
```http
HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1640000060
Retry-After: 60

{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded. Try again in 60 seconds.",
  "retryAfter": 60,
  "limit": 100,
  "remaining": 0,
  "reset": "2024-01-01T12:01:00.000Z"
}
```

## ⚙️ Configuration

### Rate Limit Tiers

Default configuration in `src/config/config.js`:

```javascript
tiers: {
  anonymous: {
    points: 50,      // 50 requests
    duration: 60000, // per minute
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
}
```

### Route-Specific Policies

```javascript
routes: {
  '/api/auth/login': {
    points: 5,           // Only 5 login attempts
    duration: 60000,     // per minute
    blockDuration: 300,  // Block for 5 minutes
  },
  '/api/heavy/compute': {
    points: 10,
    duration: 60000,
  },
}
```

### Exemptions

```javascript
exemptions: {
  users: ['user-id-1', 'user-id-2'],
  ips: ['127.0.0.1', '::1'],
  apiKeys: ['special-key-1'],
}
```

## 🏗️ Architecture

### System Components

```
┌─────────────────┐
│  React Client   │
│  (Port 3000)    │
└────────┬────────┘
         │ HTTP
         ▼
┌─────────────────────────────────────┐
│      Express Server (Port 5000)      │
│  ┌────────────────────────────────┐  │
│  │  Rate Limit Middleware         │  │
│  │  ├─ Identity Derivation        │  │
│  │  ├─ Redis Check (Lua Scripts)  │  │
│  │  └─ Header Setting             │  │
│  └────────────────────────────────┘  │
└───┬──────────────────────────────┬───┘
    │                              │
    ▼                              ▼
┌─────────┐                  ┌──────────┐
│  Redis  │                  │ MongoDB  │
│  Cache  │                  │  Audit   │
└─────────┘                  └──────────┘
```

### Rate Limiting Flow

```
Request → Identity Derivation → Exemption Check → 
  → Policy Selection → Redis Check (Lua) → 
  → Allow/Deny → Audit Log → Response
```

### Lua Scripts

Two atomic Lua scripts ensure race-condition-free operation:

1. **Sliding Window**: Maintains sorted set of timestamps
2. **Token Bucket**: Implements refilling token bucket with burst

## 📊 Monitoring

### Prometheus Metrics

Access metrics at `http://localhost:5000/metrics`:

- `rate_limit_allow_total` - Allowed requests counter
- `rate_limit_deny_total` - Denied requests counter
- `rate_limit_check_duration_ms` - Check latency histogram
- `api_request_duration_ms` - API latency histogram
- `redis_operations_total` - Redis operation counter

### Health Check

```http
GET /health

{
  "status": "healthy",
  "redis": { "healthy": true },
  "mongodb": { "healthy": true }
}
```

## 🔒 Security Features

- **Helmet.js**: Security headers
- **CORS**: Configurable cross-origin policies
- **Input Validation**: express-validator for request validation
- **Secrets Management**: Environment variables for sensitive data
- **API Key Masking**: Keys never logged in plaintext
- **Rate Limit Bypass Protection**: Admin-only configuration changes

## 🚨 Troubleshooting

### Redis Connection Failed

```
Error: Redis connection failed
```

**Solution**: Ensure Redis is running on the configured port.

```powershell
# Test Redis connection
redis-cli ping
# Should return: PONG
```

### MongoDB Connection Error

```
Error: Failed to connect to MongoDB
```

**Solution**: 
1. Verify your MongoDB Atlas connection string in `.env`
2. Whitelist your IP address in MongoDB Atlas
3. Check network connectivity

### Rate Limiter Not Working

```
WARNING: No requests were throttled
```

**Solution**:
1. Verify `RATE_LIMIT_ENABLED=true` in `.env`
2. Check Redis is connected: `GET /health`
3. Review rate limit configuration

## 🎨 React Client Usage

### 1. Register/Login
- Create an account or login with existing credentials
- Your API key will be displayed (save it for API usage)

### 2. Test Endpoints
- Click endpoint buttons to send requests
- Watch the rate limit quota decrease
- Observe 429 responses when limit exceeded

### 3. Visualize Data
- Real-time chart shows remaining quota
- Request history tracks all calls
- Countdown timer shows reset time

### 4. Burst Testing
- "Send Burst" button fires 10 rapid requests
- Tests circuit breaker and concurrency handling

## 📦 Deployment

### Environment Variables for Production

```env
NODE_ENV=production
PORT=5000

# Use strong secrets
JWT_SECRET=<generate-strong-secret>
ADMIN_API_KEY=<generate-strong-secret>

# Production Redis (e.g., Redis Cloud)
REDIS_HOST=redis-12345.cloud.redislabs.com
REDIS_PORT=12345
REDIS_PASSWORD=<your-redis-password>

# MongoDB Atlas
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/

# Enable metrics
ENABLE_METRICS=true
```

### Docker Deployment

```dockerfile
# Dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src ./src
EXPOSE 5000
CMD ["node", "src/server.js"]
```

```bash
docker build -t rate-limiter .
docker run -p 5000:5000 --env-file .env rate-limiter
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

MIT License - feel free to use this in your projects!

## 🙏 Acknowledgments

- Redis for high-performance caching
- MongoDB for flexible data storage
- Express.js for robust API framework
- React and Recharts for beautiful visualizations

---

**Made with ❤️ for learning and production use**
