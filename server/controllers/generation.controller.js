const mongoose = require('mongoose');
const Project = require('../models/Project');
const Media = require('../models/Media');
const GenerationJob = require('../models/GenerationJob');
const Video = require('../models/Video');
const devStore = require('../utils/devMemoryStore');
const { pickEligibleProvider } = require('../services/aiProvider.service');
const {
  enqueueGenerationJob,
  requestCancelJob,
  retryGenerationJob
} = require('../services/generationWorker.service');
const { successResponse, paginatedResponse, errorResponse } = require('../utils/apiResponse');

const findOwnedProject = async (projectId, userId) => {
  if (!projectId) return null;
  if (mongoose.connection.readyState === 1) {
    return await Project.findOne({ _id: projectId, userId });
  }
  return devStore.projects.find(
    (p) => p._id.toString() === projectId.toString() && p.userId.toString() === userId.toString()
  );
};

const findOwnedMedia = async (mediaId, userId) => {
  if (!mediaId) return null;
  if (mongoose.connection.readyState === 1) {
    return await Media.findOne({ _id: mediaId, userId });
  }
  return devStore.media.find(
    (m) => m._id.toString() === mediaId.toString() && m.userId.toString() === userId.toString()
  );
};

const findOwnedJob = async (jobId, userId) => {
  if (mongoose.connection.readyState === 1) {
    return await GenerationJob.findOne({ _id: jobId, userId });
  }
  return devStore.generationJobs.find(
    (j) => j._id.toString() === jobId.toString() && j.userId.toString() === userId.toString()
  );
};

const findVideoById = async (videoId) => {
  if (!videoId) return null;
  if (mongoose.connection.readyState === 1) {
    return await Video.findById(videoId);
  }
  return devStore.videos.find((v) => v._id.toString() === videoId.toString()) || null;
};

const validateGenerationInputs = ({ language, aspectRatio }) => {
  if (language && !['Telugu', 'English'].includes(language)) {
    return 'Language must be either Telugu or English.';
  }
  if (aspectRatio && !['9:16', '16:9', '1:1'].includes(aspectRatio)) {
    return 'Aspect ratio must be 9:16, 16:9, or 1:1.';
  }
  return null;
};

/**
 * Generate short video from text prompt
 * POST /api/v1/videos/generate/text
 */
const generateTextToVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      projectId,
      title,
      prompt,
      language = 'English',
      duration = 30,
      aspectRatio = '9:16',
      voiceoverEnabled = true,
      captionsEnabled = true
    } = req.body;

    if (!projectId) {
      return errorResponse(res, 400, 'Please select a project first.');
    }
    if (!prompt || !prompt.trim()) {
      return errorResponse(res, 400, 'Please enter a video prompt.');
    }

    const validationError = validateGenerationInputs({ language, aspectRatio });
    if (validationError) {
      return errorResponse(res, 400, validationError);
    }

    const project = await findOwnedProject(projectId, userId);
    if (!project) {
      return errorResponse(res, 404, 'Selected project not found.');
    }

    const provider = await pickEligibleProvider('text-to-video');
    if (!provider) {
      return errorResponse(
        res,
        503,
        'All free-tier AI providers are currently unavailable. Paid fallback is disabled.'
      );
    }

    const job = await enqueueGenerationJob({
      userId,
      projectId: project._id,
      projectTitle: project.title,
      providerName: provider.providerName,
      jobType: 'text-to-video',
      title: (title || project.title || prompt.slice(0, 48)).trim(),
      prompt: prompt.trim(),
      language,
      aspectRatio,
      duration: Math.min(Math.max(Number(duration) || 30, 5), 60),
      voiceoverEnabled: Boolean(voiceoverEnabled),
      captionsEnabled: Boolean(captionsEnabled)
    });

    return successResponse(res, 202, 'Video generation started', {
      jobId: job._id,
      status: job.status,
      progress: job.progress,
      job
    });
  } catch (error) {
    console.error('[Generate Text-to-Video Error]', error);
    return errorResponse(res, error.statusCode || 500, error.message || 'Error starting text-to-video generation');
  }
};

/**
 * Generate video from uploaded image
 * POST /api/v1/videos/generate/image
 */
const generateImageToVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      projectId,
      mediaId,
      title,
      prompt = 'Animate uploaded image with smooth cinematic camera motion',
      language = 'English',
      duration = 15,
      aspectRatio = '9:16',
      voiceoverEnabled = true,
      captionsEnabled = true
    } = req.body;

    if (!projectId) {
      return errorResponse(res, 400, 'Please select a project first.');
    }
    if (!mediaId) {
      return errorResponse(res, 400, 'Please upload a reference image first.');
    }

    const validationError = validateGenerationInputs({ language, aspectRatio });
    if (validationError) {
      return errorResponse(res, 400, validationError);
    }

    const project = await findOwnedProject(projectId, userId);
    if (!project) {
      return errorResponse(res, 404, 'Selected project not found.');
    }

    const media = await findOwnedMedia(mediaId, userId);
    if (!media) {
      return errorResponse(res, 404, 'Uploaded reference image not found.');
    }

    const provider = await pickEligibleProvider('image-to-video');
    if (!provider) {
      return errorResponse(
        res,
        503,
        'All free-tier image-to-video providers are currently unavailable.'
      );
    }

    const job = await enqueueGenerationJob(
      {
        userId,
        projectId: project._id,
        projectTitle: project.title,
        providerName: provider.providerName,
        jobType: 'image-to-video',
        title: (title || project.title || 'Image Animation').trim(),
        prompt: prompt.trim(),
        mediaId: media._id.toString(),
        language,
        aspectRatio,
        duration: Math.min(Math.max(Number(duration) || 15, 5), 60),
        voiceoverEnabled: Boolean(voiceoverEnabled),
        captionsEnabled: Boolean(captionsEnabled)
      },
      media.localPath
    );

    return successResponse(res, 202, 'Image-to-video generation started', {
      jobId: job._id,
      status: job.status,
      progress: job.progress,
      job
    });
  } catch (error) {
    console.error('[Generate Image-to-Video Error]', error);
    return errorResponse(res, error.statusCode || 500, error.message || 'Error starting image-to-video generation');
  }
};

/**
 * Generate long multi-scene video
 * POST /api/v1/videos/generate/long
 */
const generateLongVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      projectId,
      title,
      prompt,
      language = 'English',
      duration = 120,
      aspectRatio = '9:16',
      voiceoverEnabled = true,
      captionsEnabled = true
    } = req.body;

    if (!projectId) {
      return errorResponse(res, 400, 'Please select a project first.');
    }
    if (!prompt || !prompt.trim()) {
      return errorResponse(res, 400, 'Please enter a story or scene prompt.');
    }

    const validationError = validateGenerationInputs({ language, aspectRatio });
    if (validationError) {
      return errorResponse(res, 400, validationError);
    }

    const project = await findOwnedProject(projectId, userId);
    if (!project) {
      return errorResponse(res, 404, 'Selected project not found.');
    }

    const provider = await pickEligibleProvider('long-video');
    if (!provider) {
      return errorResponse(
        res,
        503,
        'All free-tier AI providers are currently unavailable. Paid fallback is disabled.'
      );
    }

    const job = await enqueueGenerationJob({
      userId,
      projectId: project._id,
      projectTitle: project.title,
      providerName: provider.providerName,
      jobType: 'long-video',
      title: (title || project.title || prompt.slice(0, 48)).trim(),
      prompt: prompt.trim(),
      language,
      aspectRatio,
      duration: Math.min(Math.max(Number(duration) || 120, 60), 600),
      voiceoverEnabled: Boolean(voiceoverEnabled),
      captionsEnabled: Boolean(captionsEnabled)
    });

    return successResponse(res, 202, 'Long multi-scene video generation started', {
      jobId: job._id,
      status: job.status,
      progress: job.progress,
      job
    });
  } catch (error) {
    console.error('[Generate Long Video Error]', error);
    return errorResponse(res, error.statusCode || 500, error.message || 'Error starting long video generation');
  }
};

/**
 * Get generation jobs history (paginated + optional status filter)
 * GET /api/v1/generation-jobs
 */
const getGenerationJobs = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const skip = (page - 1) * limit;
    const { status } = req.query;

    if (mongoose.connection.readyState === 1) {
      const query = { userId };
      if (status && status !== 'All') {
        query.status = status;
      }

      const totalItems = await GenerationJob.countDocuments(query);
      const jobs = await GenerationJob.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      return paginatedResponse(res, 200, 'Generation jobs retrieved', jobs, {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit) || 1
      });
    }

    let userJobs = devStore.generationJobs.filter(
      (j) => j.userId.toString() === userId.toString()
    );

    if (status && status !== 'All') {
      userJobs = userJobs.filter((j) => j.status === status);
    }

    const totalItems = userJobs.length;
    const paginatedItems = userJobs.slice(skip, skip + limit);

    return paginatedResponse(res, 200, 'Generation jobs retrieved (Dev Mode)', paginatedItems, {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error fetching generation jobs');
  }
};

/**
 * Get single generation job status
 * GET /api/v1/generation-jobs/:jobId
 */
const getGenerationJobStatus = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { jobId } = req.params;

    const job = await findOwnedJob(jobId, userId);
    if (!job) {
      return errorResponse(res, 404, 'Generation job not found.');
    }

    const video = job.videoId ? await findVideoById(job.videoId) : null;

    return successResponse(res, 200, 'Generation job status retrieved', {
      job,
      video
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error fetching generation job status');
  }
};

/**
 * Cancel active or queued generation job
 * POST /api/v1/generation-jobs/:jobId/cancel
 */
const cancelGenerationJob = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { jobId } = req.params;

    const job = await findOwnedJob(jobId, userId);
    if (!job) {
      return errorResponse(res, 404, 'Generation job not found.');
    }

    if (['completed', 'cancelled'].includes(job.status)) {
      return errorResponse(res, 400, `Cannot cancel a job that is already ${job.status}.`);
    }

    const updated = await requestCancelJob(jobId);

    return successResponse(res, 200, 'Generation cancellation requested', {
      job: updated
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error cancelling generation job');
  }
};

/**
 * Retry failed or paused generation job
 * POST /api/v1/generation-jobs/:jobId/retry
 */
const retryFailedJob = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { jobId } = req.params;

    const job = await findOwnedJob(jobId, userId);
    if (!job) {
      return errorResponse(res, 404, 'Generation job not found.');
    }

    if (!['failed', 'paused', 'cancelled'].includes(job.status)) {
      return errorResponse(res, 400, 'Only failed, paused, or cancelled jobs can be retried.');
    }

    if (job.attempts >= (job.maxAttempts || 3)) {
      return errorResponse(res, 429, 'Maximum retry attempts reached for this job.');
    }

    const taskKey = job.jobType === 'long-video' ? 'long-video' : job.jobType;
    const provider = await pickEligibleProvider(taskKey);
    if (!provider) {
      return errorResponse(res, 503, 'No eligible free-tier AI provider is currently available.');
    }

    let sourceImagePath = null;
    if (job.mediaId) {
      const media = await findOwnedMedia(job.mediaId, userId);
      sourceImagePath = media?.localPath || null;
    }

    const retried = await retryGenerationJob(job, sourceImagePath);

    return successResponse(res, 202, 'Generation job retry started', {
      job: retried
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error retrying generation job');
  }
};

module.exports = {
  generateTextToVideo,
  generateImageToVideo,
  generateLongVideo,
  getGenerationJobs,
  getGenerationJobStatus,
  cancelGenerationJob,
  retryFailedJob
};
