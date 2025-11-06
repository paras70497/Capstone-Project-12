const mongoose = require('mongoose');
const config = require('../config/config');
const { logger } = require('../utils/logger');

class MongoDBClient {
  constructor() {
    this.connection = null;
  }

  async connect() {
    try {
      await mongoose.connect(config.mongodb.uri, config.mongodb.options);
      
      this.connection = mongoose.connection;

      this.connection.on('connected', () => {
        logger.info('MongoDB connected successfully');
      });

      this.connection.on('error', (err) => {
        logger.error('MongoDB connection error:', err);
      });

      this.connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected');
      });

      logger.info('MongoDB connection established');
      return this.connection;
    } catch (error) {
      logger.error('Failed to connect to MongoDB:', error);
      throw error;
    }
  }

  async disconnect() {
    if (this.connection) {
      await mongoose.disconnect();
      logger.info('MongoDB disconnected');
    }
  }

  async healthCheck() {
    try {
      const state = mongoose.connection.readyState;
      // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
      return {
        healthy: state === 1,
        state: ['disconnected', 'connected', 'connecting', 'disconnecting'][state],
      };
    } catch (error) {
      return { healthy: false, reason: error.message };
    }
  }
}

const mongoClient = new MongoDBClient();

module.exports = mongoClient;
