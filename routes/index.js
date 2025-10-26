const express = require('express');
const router = express.Router();

const featureController = require('../controllers/featureController');
const usageController = require('../controllers/usageController');

// Feature routes
router.post('/features', featureController.createFeature);
router.get('/features', featureController.getFeatures);
router.put('/features/:featureKey', featureController.updateFeature);

// Usage routes
router.post('/usage/check', usageController.checkUsage);
router.post('/usage/record', usageController.recordUsage);
router.post('/usage/allocate-slot', usageController.allocateSlot);
router.post('/usage/deallocate-slot', usageController.deallocateSlot);
router.get('/usage/:userId', usageController.getUserUsage);
router.get('/usage/:userId/all', usageController.getAllUserUsage); // Make sure this line exists

module.exports = router;