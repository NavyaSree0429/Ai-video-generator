const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const { uploadImage, uploadAudio, uploadSubtitle } = require('../middleware/upload.middleware');
const mediaController = require('../controllers/media.controller');

router.use(protect);

router.post('/images', uploadImage.single('file'), mediaController.uploadMediaImage);
router.post('/audio', uploadAudio.single('file'), mediaController.uploadMediaAudio);
router.post('/subtitles', uploadSubtitle.single('file'), mediaController.uploadMediaSubtitle);
router.delete('/:mediaId', mediaController.deleteMedia);

module.exports = router;
