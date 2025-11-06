const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
  },
  tier: {
    type: String,
    enum: ['anonymous', 'standard', 'premium', 'admin'],
    default: 'standard',
  },
  apiKey: {
    type: String,
    unique: true,
    sparse: true,
  },
  rateLimitExempt: {
    type: Boolean,
    default: false,
  },
  customRateLimits: {
    points: Number,
    duration: Number,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
}, {
  timestamps: true,
});

const User = mongoose.model('User', userSchema);

module.exports = User;
