const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const instagramController = require('../controllers/instagram.controller');

const router = express.Router();

// OAuth callback validated via one-time CSRF state token
router.get('/callback', instagramController.oauthCallback);

// Authenticated Instagram Creator & Publishing endpoints
router.use(protect);

router.get('/connect', instagramController.connectInstagram);
router.get('/account', instagramController.getAccount);
router.delete('/account', instagramController.disconnectAccount);
router.get('/status', instagramController.getStatus);

router.post('/publish', instagramController.publishNow);
router.post('/schedule', instagramController.schedulePost);
router.post('/automatic-publishing', instagramController.toggleAutomaticPublishing);

router.get('/publishing-history', instagramController.getPublishingHistory);
router.get('/publish-jobs/:jobId', instagramController.getPublishJob);
router.post('/publish-jobs/:jobId/cancel', instagramController.cancelPublishJob);
router.post('/publish-jobs/:jobId/retry', instagramController.retryPublishJob);

module.exports = router;
