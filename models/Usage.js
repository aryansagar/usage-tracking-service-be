const mongoose = require('mongoose');

const usageSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    index: true
  },
  featureKey: {
    type: String,
    required: true,
    index: true
  },
  periodKey: {
    type: String,
    required: true,
    index: true
  },
  currentUsage: {
    type: Number,
    default: 0,
    min: 0
  },
  allocatedSlots: [{
    type: String,
    default: []
  }],
  lastReset: {
    type: Date,
    default: Date.now
  },
  nextReset: {
    type: Date,
    default: null // Change from required to optional with default null
  }
});

usageSchema.index({ userId: 1, featureKey: 1, periodKey: 1 }, { unique: true });

module.exports = mongoose.model('Usage', usageSchema);