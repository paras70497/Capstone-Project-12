import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

class ApiService {
  constructor() {
    this.token = localStorage.getItem('token');
    this.apiKey = localStorage.getItem('apiKey');
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }

  setApiKey(apiKey) {
    this.apiKey = apiKey;
    if (apiKey) {
      localStorage.setItem('apiKey', apiKey);
    } else {
      localStorage.removeItem('apiKey');
    }
  }

  getHeaders() {
    const headers = {
      'Content-Type': 'application/json',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    return headers;
  }

  async request(method, endpoint, data = null) {
    try {
      const config = {
        method,
        url: `${API_BASE_URL}${endpoint}`,
        headers: this.getHeaders(),
      };

      if (data) {
        config.data = data;
      }

      const response = await axios(config);

      // Extract rate limit headers
      const rateLimitInfo = {
        limit: parseInt(response.headers['x-ratelimit-limit'] || '0', 10),
        remaining: parseInt(response.headers['x-ratelimit-remaining'] || '0', 10),
        reset: parseInt(response.headers['x-ratelimit-reset'] || '0', 10),
        retryAfter: parseInt(response.headers['retry-after'] || '0', 10),
      };

      return {
        data: response.data,
        status: response.status,
        rateLimit: rateLimitInfo,
      };
    } catch (error) {
      if (error.response) {
        // Extract rate limit headers from error response
        const rateLimitInfo = {
          limit: parseInt(error.response.headers['x-ratelimit-limit'] || '0', 10),
          remaining: parseInt(error.response.headers['x-ratelimit-remaining'] || '0', 10),
          reset: parseInt(error.response.headers['x-ratelimit-reset'] || '0', 10),
          retryAfter: parseInt(error.response.headers['retry-after'] || '0', 10),
        };

        throw {
          message: error.response.data.error || error.message,
          status: error.response.status,
          rateLimit: rateLimitInfo,
          data: error.response.data,
        };
      }
      throw {
        message: error.message,
        status: 0,
      };
    }
  }

  // Auth endpoints
  async register(username, email, password) {
    return this.request('POST', '/auth/register', { username, email, password });
  }

  async login(email, password) {
    return this.request('POST', '/auth/login', { email, password });
  }

  async getCurrentUser() {
    return this.request('GET', '/auth/me');
  }

  // Test endpoints
  async callTestEndpoint(endpoint) {
    return this.request('GET', `/test/${endpoint}`);
  }

  async callTestPost(endpoint, data) {
    return this.request('POST', `/test/${endpoint}`, data);
  }

  // Admin endpoints
  async getStats(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    return this.request('GET', `/admin/stats?${params}`);
  }

  async getHealth() {
    return this.request('GET', '/admin/health');
  }
}

export default new ApiService();
