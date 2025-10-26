const Feature = require('../models/Feature');

exports.createFeature = async (req, res) => {
  try {
    const { featureKey, quotaType, limit, resetPeriod, description } = req.body;

    // Validate required fields
    if (!featureKey || !quotaType || limit === undefined) {
      return res.status(400).json({
        success: false,
        error: 'featureKey, quotaType, and limit are required'
      });
    }

    // Validate quotaType values
    if (!['consumable', 'slot_based'].includes(quotaType)) {
      return res.status(400).json({
        success: false,
        error: 'quotaType must be either "consumable" or "slot_based"'
      });
    }

    // Validate resetPeriod based on quotaType
    if (quotaType === 'consumable' && !resetPeriod) {
      return res.status(400).json({
        success: false,
        error: 'resetPeriod is required for consumable quota type'
      });
    }

    if (quotaType === 'slot_based' && resetPeriod) {
      return res.status(400).json({
        success: false,
        error: 'resetPeriod should not be provided for slot_based quota type'
      });
    }

    // Validate resetPeriod values if provided
    if (resetPeriod && !['daily', 'weekly', 'monthly'].includes(resetPeriod)) {
      return res.status(400).json({
        success: false,
        error: 'resetPeriod must be daily, weekly, or monthly'
      });
    }

    // Validate limit is positive
    if (limit <= 0) {
      return res.status(400).json({
        success: false,
        error: 'limit must be greater than 0'
      });
    }

    const feature = new Feature({
      featureKey,
      quotaType,
      limit,
      resetPeriod: quotaType === 'consumable' ? resetPeriod : null,
      description
    });

    await feature.save();

    res.status(201).json({
      success: true,
      feature
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        error: `Feature with key "${req.body.featureKey}" already exists`
      });
    }
    res.status(400).json({ 
      success: false,
      error: error.message 
    });
  }
};

exports.getFeatures = async (req, res) => {
  try {
    const features = await Feature.find().sort({ createdAt: -1 });
    res.json({ 
      success: true,
      features 
    });
  } catch (error) {
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
};

exports.updateFeature = async (req, res) => {
  try {
    const { featureKey } = req.params;
    const updates = req.body;

    // Validate limit if provided
    if (updates.limit !== undefined && updates.limit <= 0) {
      return res.status(400).json({
        success: false,
        error: 'limit must be greater than 0'
      });
    }

    // Validate resetPeriod if provided
    if (updates.resetPeriod && !['daily', 'weekly', 'monthly'].includes(updates.resetPeriod)) {
      return res.status(400).json({
        success: false,
        error: 'resetPeriod must be daily, weekly, or monthly'
      });
    }

    const feature = await Feature.findOne({ featureKey });
    if (!feature) {
      return res.status(404).json({ 
        success: false,
        error: 'Feature not found' 
      });
    }

    // Prevent changing quota type
    if (updates.quotaType && updates.quotaType !== feature.quotaType) {
      return res.status(400).json({
        success: false,
        error: 'Cannot change quota type of existing feature'
      });
    }

    // Don't allow setting resetPeriod for slot_based features
    if (feature.quotaType === 'slot_based' && updates.resetPeriod) {
      return res.status(400).json({
        success: false,
        error: 'Cannot set resetPeriod for slot_based features'
      });
    }

    // Don't allow removing resetPeriod for consumable features
    if (feature.quotaType === 'consumable' && updates.resetPeriod === null) {
      return res.status(400).json({
        success: false,
        error: 'resetPeriod is required for consumable features'
      });
    }

    Object.assign(feature, updates);
    await feature.save();

    res.json({
      success: true,
      feature
    });
  } catch (error) {
    res.status(400).json({ 
      success: false,
      error: error.message 
    });
  }
};