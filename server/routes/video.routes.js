const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const generationController = require('../controllers/generation.controller');
const videoController = require('../controllers/video.controller');

router.use(protect);

// Video Generation endpoints (must come before /:videoId)
router.post('/generate/text', generationController.generateTextToVideo);
router.post('/generate/image', generationController.generateImageToVideo);
router.post('/generate/long', generationController.generateLongVideo);

// Video Management endpoints
router.get('/', videoController.getVideos);
router.get('/:videoId', videoController.getVideoById);
router.patch('/:videoId', videoController.updateVideo);
router.delete('/:videoId', videoController.deleteVideo);

module.exports = router;
