const mongoose = require('mongoose');
const GenerationJob = require('../models/GenerationJob');
const Video = require('../models/Video');
const devStore = require('../utils/devMemoryStore');
const { pickEligibleProvider } = require('./aiProvider.service');
const { requestVideoGeneration, requestImageToVideo } = require('../integrations/ai/pythonClient');
const { renderVideoAsset, getDimensions } = require('./ffmpegRender.service');

const cancelledJobIds = new Set();

const saveJobUpdate = async (jobId, updates) => {
  if (mongoose.connection.readyState === 1) {
    return await GenerationJob.findByIdAndUpdate(jobId, { $set: updates }, { new: true });
  }

  const idx = devStore.generationJobs.findIndex((j) => j._id.toString() === jobId.toString());
  if (idx !== -1) {
    devStore.generationJobs[idx] = {
      ...devStore.generationJobs[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    return devStore.generationJobs[idx];
  }
  return null;
};

const createVideoRecord = async (videoPayload) => {
  if (mongoose.connection.readyState === 1) {
    return await Video.create(videoPayload);
  }

  const doc = {
    _id: new mongoose.Types.ObjectId().toString(),
    ...videoPayload,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  devStore.videos.unshift(doc);
  return doc;
};

const updateVideoRecord = async (videoId, updates) => {
  if (mongoose.connection.readyState === 1) {
    return await Video.findByIdAndUpdate(videoId, { $set: updates }, { new: true });
  }

  const idx = devStore.videos.findIndex((v) => v._id.toString() === videoId.toString());
  if (idx !== -1) {
    devStore.videos[idx] = {
      ...devStore.videos[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    return devStore.videos[idx];
  }
  return null;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const runGenerationPipeline = async (job, sourceImagePath = null) => {
  const jobId = job._id.toString();

  try {
    if (cancelledJobIds.has(jobId)) {
      return;
    }

    await saveJobUpdate(jobId, {
      status: 'processing',
      progress: 15,
      startedAt: new Date().toISOString(),
      statusMessage: 'Verifying free-tier AI provider eligibility...'
    });

    const taskKey = job.jobType === 'long-video' ? 'long-video' : job.jobType;
    const provider = await pickEligibleProvider(taskKey);

    if (!provider) {
      await saveJobUpdate(jobId, {
        status: 'paused',
        progress: 0,
        statusMessage: 'All free-tier AI providers are currently unavailable. Job paused to prevent paid charges.',
        errorMessage: 'No eligible free AI provider available.'
      });
      return;
    }

    if (cancelledJobIds.has(jobId)) return;

    await saveJobUpdate(jobId, {
      providerName: provider.providerName,
      progress: 35,
      statusMessage: `Generating ${job.language} visual scenes via ${provider.providerName}...`
    });

    // Notify Python AI microservice if reachable (automatically falls back to local Node adapter if offline)
    if (job.jobType === 'image-to-video') {
      await requestImageToVideo({
        jobId,
        imageReference: sourceImagePath || '',
        prompt: job.prompt,
        duration: job.duration,
        aspectRatio: job.aspectRatio
      });
    } else {
      await requestVideoGeneration({
        jobId,
        generationType: job.jobType,
        prompt: job.prompt,
        language: job.language,
        duration: job.duration,
        aspectRatio: job.aspectRatio
      });
    }

    await sleep(400);
    if (cancelledJobIds.has(jobId)) return;

    await saveJobUpdate(jobId, {
      progress: 65,
      statusMessage: job.voiceoverEnabled
        ? `Synthesizing ${job.language} voiceover & rendering ${job.aspectRatio} MP4 via FFmpeg...`
        : `Rendering ${job.aspectRatio} MP4 video via FFmpeg...`
    });

    const { label } = getDimensions(job.aspectRatio);
    const rendered = await renderVideoAsset({
      jobId,
      prompt: job.prompt,
      jobType: job.jobType,
      language: job.language,
      aspectRatio: job.aspectRatio,
      duration: job.duration,
      voiceoverEnabled: job.voiceoverEnabled !== false,
      captionsEnabled: job.captionsEnabled !== false,
      sourceImagePath,
      onProgress: async (pct, msg) => {
        if (!cancelledJobIds.has(jobId)) {
          await saveJobUpdate(jobId, { progress: pct, statusMessage: msg });
        }
      }
    });

    if (cancelledJobIds.has(jobId)) return;

    await saveJobUpdate(jobId, {
      progress: 94,
      statusMessage: 'Finalizing video metadata & thumbnail...'
    });

    const scenes = Array.isArray(rendered.scenes) ? rendered.scenes : [];

    let videoId = job.videoId;
    if (videoId) {
      await updateVideoRecord(videoId, {
        videoUrl: rendered.videoUrl,
        thumbnailUrl: rendered.thumbnailUrl,
        resolution: rendered.resolution || label,
        providerUsed: provider.providerName,
        narrationText: rendered.narrationText || '',
        status: 'completed',
        scenes
      });
    } else {
      const videoDoc = await createVideoRecord({
        userId: job.userId,
        projectId: job.projectId,
        title: job.title || 'Generated AI Video',
        prompt: job.prompt,
        videoType: job.jobType === 'long-video' ? 'long' : 'short',
        generationType: job.jobType === 'image-to-video' ? 'image-to-video' : 'text-to-video',
        language: job.language,
        duration: job.duration,
        aspectRatio: job.aspectRatio,
        resolution: rendered.resolution || label,
        videoUrl: rendered.videoUrl,
        thumbnailUrl: rendered.thumbnailUrl,
        providerUsed: provider.providerName,
        narrationText: rendered.narrationText || '',
        status: 'completed',
        captionsEnabled: job.captionsEnabled,
        voiceoverEnabled: job.voiceoverEnabled,
        scenes
      });
      videoId = videoDoc._id;
    }

    if (cancelledJobIds.has(jobId)) return;

    await saveJobUpdate(jobId, {
      videoId,
      status: 'completed',
      progress: 100,
      statusMessage: 'Video generation completed successfully.',
      completedAt: new Date().toISOString(),
      errorMessage: null
    });
  } catch (error) {
    console.error(`[Generation Worker Error] Job ${jobId}:`, error);
    await saveJobUpdate(jobId, {
      status: 'failed',
      statusMessage: 'Video generation failed.',
      errorMessage: error.message || 'Unexpected processing error.'
    });
  }
};

const enqueueGenerationJob = async (jobPayload, sourceImagePath = null) => {
  let jobDoc;

  if (mongoose.connection.readyState === 1) {
    jobDoc = await GenerationJob.create({
      ...jobPayload,
      status: 'queued',
      progress: 5,
      attempts: 1
    });
  } else {
    jobDoc = {
      _id: new mongoose.Types.ObjectId().toString(),
      ...jobPayload,
      status: 'queued',
      progress: 5,
      attempts: 1,
      errorMessage: null,
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    devStore.generationJobs.unshift(jobDoc);
  }

  // Trigger non-blocking async pipeline
  setImmediate(() => {
    runGenerationPipeline(jobDoc, sourceImagePath);
  });

  return jobDoc;
};

const requestCancelJob = async (jobId) => {
  cancelledJobIds.add(jobId.toString());
  return await saveJobUpdate(jobId, {
    status: 'cancelled',
    statusMessage: 'Generation cancelled by user.'
  });
};

const retryGenerationJob = async (job, sourceImagePath = null) => {
  const jobId = job._id.toString();
  cancelledJobIds.delete(jobId);

  const updated = await saveJobUpdate(jobId, {
    status: 'queued',
    progress: 5,
    attempts: (job.attempts || 0) + 1,
    errorMessage: null,
    statusMessage: 'Retrying generation with free-tier AI provider...'
  });

  setImmediate(() => {
    runGenerationPipeline(updated, sourceImagePath);
  });

  return updated;
};

module.exports = {
  enqueueGenerationJob,
  requestCancelJob,
  retryGenerationJob
};
