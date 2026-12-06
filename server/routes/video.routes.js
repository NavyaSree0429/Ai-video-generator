const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const generationController = require('../controllers/generation.controller');
const videoController = require('../controllers/video.controller');
const editingController = require('../controllers/editing.controller');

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

// Phase 4: FFmpeg Video Editing & Export endpoints
router.post('/:videoId/edit/trim', editingController.trimVideo);
router.post('/:videoId/edit/crop', editingController.cropVideo);
router.post('/:videoId/edit/text', editingController.addTextOverlay);
router.post('/:videoId/edit/subtitles', editingController.addSubtitles);
router.post('/:videoId/edit/audio', editingController.editAudio);
router.post('/:videoId/edit/merge', editingController.mergeScenes);
router.post('/:videoId/edit/reset', editingController.resetEdits);
router.post('/:videoId/edit/thumbnail', editingController.extractThumbnail);
router.post('/:videoId/export', editingController.exportVideo);

module.exports = router;
