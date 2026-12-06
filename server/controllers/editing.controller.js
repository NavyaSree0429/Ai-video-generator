const mongoose = require('mongoose');
const Video = require('../models/Video');
const Media = require('../models/Media');
const GenerationJob = require('../models/GenerationJob');
const devStore = require('../utils/devMemoryStore');
const editingService = require('../services/videoEditing.service');
const { successResponse, errorResponse } = require('../utils/apiResponse');

const findOwnedVideo = async (videoId, userId) => {
  if (mongoose.connection.readyState === 1) {
    return await Video.findOne({ _id: videoId, userId });
  }
  return devStore.videos.find(
    (v) => v._id.toString() === videoId.toString() && v.userId.toString() === userId.toString()
  ) || null;
};

const findOwnedMedia = async (mediaId, userId) => {
  if (!mediaId) return null;
  if (mongoose.connection.readyState === 1) {
    return await Media.findOne({ _id: mediaId, userId });
  }
  return devStore.media.find(
    (m) => m._id.toString() === mediaId.toString() && m.userId.toString() === userId.toString()
  ) || null;
};

const persistVideoUpdate = async (video, updates, historyEntry = null) => {
  const originalUrl = video.originalVideoUrl || video.videoUrl;
  const nextHistory = historyEntry
    ? [...(video.editHistory || []), { ...historyEntry, appliedAt: new Date().toISOString() }]
    : video.editHistory || [];

  const finalUpdates = {
    ...updates,
    originalVideoUrl: originalUrl,
    editHistory: nextHistory
  };

  if (mongoose.connection.readyState === 1) {
    return await Video.findByIdAndUpdate(video._id, { $set: finalUpdates }, { new: true });
  }

  const idx = devStore.videos.findIndex((v) => v._id.toString() === video._id.toString());
  if (idx !== -1) {
    devStore.videos[idx] = {
      ...devStore.videos[idx],
      ...finalUpdates,
      updatedAt: new Date().toISOString()
    };
    return devStore.videos[idx];
  }
  return null;
};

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

/**
 * POST /api/v1/videos/:videoId/edit/trim
 */
const trimVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const { startTime = 0, endTime } = req.body;
    const result = await editingService.trimVideo({ video, startTime, endTime });
    const updated = await persistVideoUpdate(video, result, {
      action: 'trim',
      details: `Trimmed ${startTime}s to ${endTime}s`
    });

    return successResponse(res, 200, 'Video trimmed successfully', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error trimming video');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/crop
 */
const cropVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const { aspectRatio = '9:16' } = req.body;
    if (!['9:16', '16:9', '1:1'].includes(aspectRatio)) {
      return errorResponse(res, 400, 'Aspect ratio must be 9:16, 16:9, or 1:1.');
    }

    const result = await editingService.cropVideo({ video, aspectRatio });
    const updated = await persistVideoUpdate(video, result, {
      action: 'crop',
      details: `Cropped to ${aspectRatio}`
    });

    return successResponse(res, 200, 'Video cropped successfully', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error cropping video');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/text
 */
const addTextOverlay = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const { text, position = 'bottom', fontSize = 32 } = req.body;
    if (!text || !text.trim()) {
      return errorResponse(res, 400, 'Overlay text is required.');
    }

    const result = await editingService.addTextOverlay({ video, text, position, fontSize });
    const updated = await persistVideoUpdate(video, result, {
      action: 'text',
      details: `Added overlay "${text.trim().slice(0, 30)}" (${position})`
    });

    return successResponse(res, 200, 'Text overlay added successfully', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error adding text overlay');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/subtitles
 */
const addSubtitles = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const {
      language = video.language || 'English',
      subtitleText = '',
      subtitleFileId = null,
      burnIntoVideo = true
    } = req.body;

    let subtitleFilePath = null;
    if (subtitleFileId) {
      const media = await findOwnedMedia(subtitleFileId, userId);
      if (!media) return errorResponse(res, 404, 'Subtitle file not found.');
      subtitleFilePath = media.localPath;
    }

    const result = await editingService.addSubtitles({
      video,
      language,
      subtitleText,
      subtitleFilePath,
      burnIntoVideo
    });

    const updated = await persistVideoUpdate(video, result, {
      action: 'subtitles',
      details: `Applied ${language} subtitles`
    });

    return successResponse(res, 200, 'Subtitles applied successfully', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error applying subtitles');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/audio
 */
const editAudio = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const {
      audioMediaId = null,
      audioType = 'background',
      volume = 0.85,
      ttsNarrationText = '',
      language = video.language || 'English'
    } = req.body;

    let audioFilePath = null;
    if (audioMediaId) {
      const media = await findOwnedMedia(audioMediaId, userId);
      if (!media) return errorResponse(res, 404, 'Uploaded audio file not found.');
      audioFilePath = media.localPath;
    }

    const result = await editingService.mixOrReplaceAudio({
      video,
      audioFilePath,
      audioType,
      volume,
      ttsNarrationText,
      language
    });

    const updated = await persistVideoUpdate(video, result, {
      action: 'audio',
      details: `Updated ${audioType} audio (volume ${Math.round(Number(volume) * 100)}%)`
    });

    return successResponse(res, 200, 'Audio updated successfully', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error updating video audio');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/merge
 */
const mergeScenes = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const primaryVideo = await findOwnedVideo(req.params.videoId, userId);
    if (!primaryVideo) return errorResponse(res, 404, 'Primary video not found.');

    const { sceneVideoIds = [] } = req.body;
    if (!Array.isArray(sceneVideoIds) || sceneVideoIds.length < 2) {
      return errorResponse(res, 400, 'Please select at least 2 videos to merge.');
    }

    const sceneVideos = [];
    for (const id of sceneVideoIds) {
      const v = await findOwnedVideo(id, userId);
      if (!v) return errorResponse(res, 404, `Referenced video ${id} not found.`);
      sceneVideos.push(v);
    }

    const result = await editingService.mergeVideos({ primaryVideo, sceneVideos });
    const updated = await persistVideoUpdate(primaryVideo, result, {
      action: 'merge',
      details: `Merged ${sceneVideos.length} videos`
    });

    return successResponse(res, 200, 'Videos merged successfully', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error merging videos');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/reset
 */
const resetEdits = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const restoredUrl = video.originalVideoUrl || video.videoUrl;
    const localPath = editingService.resolveLocalPath(restoredUrl);
    const thumbUrl = localPath
      ? await editingService.extractThumbnailAt(localPath, 1, `reset_${video._id}`)
      : video.thumbnailUrl;

    const updated = await persistVideoUpdate(
      video,
      {
        videoUrl: restoredUrl,
        thumbnailUrl: thumbUrl || video.thumbnailUrl,
        editHistory: []
      },
      null
    );

    return successResponse(res, 200, 'Video reset to original version', { video: updated });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error resetting video edits');
  }
};

/**
 * POST /api/v1/videos/:videoId/edit/thumbnail
 */
const extractThumbnail = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const { timestamp = 1 } = req.body;
    const localPath = editingService.resolveLocalPath(video.videoUrl);
    if (!localPath) return errorResponse(res, 404, 'Video file not found on disk.');

    const thumbnailUrl = await editingService.extractThumbnailAt(localPath, timestamp, `frame_${video._id}`);
    const updated = await persistVideoUpdate(video, { thumbnailUrl }, {
      action: 'thumbnail',
      details: `Extracted thumbnail at ${timestamp}s`
    });

    return successResponse(res, 200, 'Thumbnail extracted successfully', {
      thumbnailUrl,
      video: updated
    });
  } catch (error) {
    return errorResponse(res, 400, error.message || 'Error extracting thumbnail');
  }
};

/**
 * POST /api/v1/videos/:videoId/export
 */
const exportVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const video = await findOwnedVideo(req.params.videoId, userId);
    if (!video) return errorResponse(res, 404, 'Video not found.');

    const {
      format = 'mp4',
      resolution = '1080p',
      aspectRatio = video.aspectRatio || '9:16',
      caption,
      hashtags
    } = req.body;

    const jobPayload = {
      userId,
      projectId: video.projectId,
      projectTitle: video.title,
      videoId: video._id,
      providerName: 'FFmpeg',
      jobType: 'video-export',
      title: `Export: ${video.title}`,
      prompt: `Exporting ${format.toUpperCase()} (${resolution}, ${aspectRatio})`,
      language: video.language || 'English',
      aspectRatio,
      duration: video.duration,
      status: 'queued',
      progress: 10,
      statusMessage: `Encoding ${format.toUpperCase()} (${resolution}) via FFmpeg...`,
      attempts: 1
    };

    let jobDoc;
    if (mongoose.connection.readyState === 1) {
      jobDoc = await GenerationJob.create(jobPayload);
    } else {
      jobDoc = {
        _id: new mongoose.Types.ObjectId().toString(),
        ...jobPayload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      devStore.generationJobs.unshift(jobDoc);
    }

    const jobId = jobDoc._id.toString();

    setImmediate(async () => {
      try {
        await saveJobUpdate(jobId, {
          status: 'processing',
          progress: 45,
          startedAt: new Date().toISOString(),
          statusMessage: `Encoding ${format.toUpperCase()} + AAC via FFmpeg...`
        });

        const exported = await editingService.exportVideoFile({
          video,
          format,
          resolution,
          aspectRatio
        });

        const metadataUpdates = {
          ...exported,
          ...(caption !== undefined ? { caption } : {}),
          ...(Array.isArray(hashtags) ? { hashtags } : {})
        };

        await persistVideoUpdate(video, metadataUpdates, {
          action: 'export',
          details: `Exported ${format.toUpperCase()} at ${resolution} (${aspectRatio})`
        });

        await saveJobUpdate(jobId, {
          status: 'completed',
          progress: 100,
          completedAt: new Date().toISOString(),
          statusMessage: 'Video exported successfully!'
        });
      } catch (err) {
        await saveJobUpdate(jobId, {
          status: 'failed',
          errorMessage: err.message || 'FFmpeg export failed',
          statusMessage: 'Export failed.'
        });
      }
    });

    return successResponse(res, 202, 'Video export started', {
      jobId,
      status: 'queued',
      progress: 10
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error starting video export');
  }
};

module.exports = {
  trimVideo,
  cropVideo,
  addTextOverlay,
  addSubtitles,
  editAudio,
  mergeScenes,
  resetEdits,
  extractThumbnail,
  exportVideo
};
