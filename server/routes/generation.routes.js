const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const generationController = require('../controllers/generation.controller');

router.use(protect);

router.get('/', generationController.getGenerationJobs);
router.get('/:jobId', generationController.getGenerationJobStatus);
router.post('/:jobId/cancel', generationController.cancelGenerationJob);
router.post('/:jobId/retry', generationController.retryFailedJob);

module.exports = router;
