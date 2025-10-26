const Feature = require('../models/Feature');
const quotaService = require('../services/quotaService');

exports.getAllUserUsage = async (req, res) => {
  try {
    const { userId } = req.params;
    
    if (!userId) {
      return res.status(400).json({ 
        success: false,
        error: 'userId parameter is required' 
      });
    }

    // Get all features first
    const features = await Feature.find();
    
    // Get usage for each feature for this user
    const usageData = [];
    
    for (const feature of features) {
      try {
        const usage = await quotaService.getUserUsage(userId, feature.featureKey);
        usageData.push(usage);
      } catch (error) {
        // If no usage data exists, create empty usage object
        const emptyUsage = {
          userId,
          featureKey: feature.featureKey,
          currentUsage: 0,
          limit: feature.limit,
          remaining: feature.limit,
          resetsAt: null,
          allocatedSlots: []
        };
        
        // Calculate reset time for consumable features
        if (feature.quotaType === 'consumable' && feature.resetPeriod) {
          emptyUsage.resetsAt = quotaService.calculateNextReset(feature);
        }
        
        usageData.push(emptyUsage);
      }
    }

    res.json({
      success: true,
      userId,
      usage: usageData
    });
  } catch (error) {
    res.status(400).json({ 
      success: false,
      error: error.message 
    });
  }
};

// Make sure you have all your other existing methods below this...
exports.checkUsage = async (req, res) => {
  try {
    const { userId, featureKey, requestedAmount } = req.body;

    if (!userId || !featureKey || requestedAmount === undefined) {
      return res.status(400).json({
        error: 'userId, featureKey, and requestedAmount are required'
      });
    }

    const result = await quotaService.checkUsage(userId, featureKey, requestedAmount);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.recordUsage = async (req, res) => {
  try {
    const { userId, featureKey, amount, metadata } = req.body;

    if (!userId || !featureKey || amount === undefined) {
      return res.status(400).json({
        error: 'userId, featureKey, and amount are required'
      });
    }

    const result = await quotaService.recordUsage(userId, featureKey, amount, metadata);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.allocateSlot = async (req, res) => {
  try {
    const { userId, featureKey, slotId, metadata } = req.body;

    if (!userId || !featureKey || !slotId) {
      return res.status(400).json({
        error: 'userId, featureKey, and slotId are required'
      });
    }

    const result = await quotaService.allocateSlot(userId, featureKey, slotId, metadata);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.deallocateSlot = async (req, res) => {
  try {
    const { userId, featureKey, slotId } = req.body;

    if (!userId || !featureKey || !slotId) {
      return res.status(400).json({
        error: 'userId, featureKey, and slotId are required'
      });
    }

    const result = await quotaService.deallocateSlot(userId, featureKey, slotId);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

exports.getUserUsage = async (req, res) => {
  try {
    const { userId } = req.params;
    const { featureKey } = req.query;
    
    if (!featureKey) {
      return res.status(400).json({ 
        success: false,
        error: 'featureKey query parameter is required' 
      });
    }

    const result = await quotaService.getUserUsage(userId, featureKey);
    res.json(result);
  } catch (error) {
    res.status(400).json({ 
      success: false,
      error: error.message 
    });
  }
};