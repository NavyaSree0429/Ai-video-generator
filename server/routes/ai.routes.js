const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const aiController = require('../controllers/ai.controller');

router.use(protect);

// Provider management
router.get('/providers', aiController.listProviders);
router.get('/providers/status', aiController.providerStatus);

// AI Content Assistance
router.post('/scripts/generate', aiController.createScript);
router.post('/captions/generate', aiController.createCaption);
router.post('/hashtags/generate', aiController.createHashtags);
router.post('/translate', aiController.translateContent);
router.post('/thumbnails/generate', aiController.createThumbnail);

module.exports = router;
