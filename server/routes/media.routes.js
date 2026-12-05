const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const { uploadImage } = require('../middleware/upload.middleware');
const mediaController = require('../controllers/media.controller');

router.use(protect);

router.post('/images', uploadImage.single('file'), mediaController.uploadMediaImage);
router.delete('/:mediaId', mediaController.deleteMedia);

module.exports = router;
