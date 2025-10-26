const mongoose = require('mongoose');

const featureSchema = new mongoose.Schema({
  featureKey: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  quotaType: {
    type: String,
    required: true,
    enum: ['consumable', 'slot_based']  // Changed from 'slot-based' to 'slot_based'
  },
  limit: {
    type: Number,
    required: true,
    min: 0
  },
  resetPeriod: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', null],
    default: null
  },
  description: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

featureSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Validate resetPeriod based on quotaType
  if (this.quotaType === 'consumable' && !this.resetPeriod) {
    return next(new Error('resetPeriod is required for consumable quota type'));
  }
  
  if (this.quotaType === 'slot_based' && this.resetPeriod) {
    return next(new Error('resetPeriod should not be provided for slot_based quota type'));
  }
  
  next();
});

module.exports = mongoose.model('Feature', featureSchema);