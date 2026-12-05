const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Video = require('../models/Video');
const devStore = require('../utils/devMemoryStore');
const { successResponse, paginatedResponse, errorResponse } = require('../utils/apiResponse');

/**
 * Get all user videos (paginated + optional projectId/status filters)
 * GET /api/v1/videos
 */
const getVideos = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const skip = (page - 1) * limit;
    const { projectId, status } = req.query;

    if (mongoose.connection.readyState === 1) {
      const query = { userId };
      if (projectId) query.projectId = projectId;
      if (status) query.status = status;

      const totalItems = await Video.countDocuments(query);
      const videos = await Video.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      return paginatedResponse(res, 200, 'Videos retrieved successfully', videos, {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit) || 1
      });
    }

    let userVideos = devStore.videos.filter(
      (v) => v.userId.toString() === userId.toString()
    );
    if (projectId) {
      userVideos = userVideos.filter((v) => v.projectId.toString() === projectId.toString());
    }
    if (status) {
      userVideos = userVideos.filter((v) => v.status === status);
    }

    const totalItems = userVideos.length;
    const paginatedItems = userVideos.slice(skip, skip + limit);

    return paginatedResponse(res, 200, 'Videos retrieved successfully (Dev Mode)', paginatedItems, {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error retrieving videos');
  }
};

/**
 * Get single video by ID
 * GET /api/v1/videos/:videoId
 */
const getVideoById = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { videoId } = req.params;

    if (mongoose.connection.readyState === 1) {
      const video = await Video.findOne({ _id: videoId, userId });
      if (!video) return errorResponse(res, 404, 'Video not found.');
      return successResponse(res, 200, 'Video retrieved', { video });
    }

    const video = devStore.videos.find(
      (v) => v._id.toString() === videoId.toString() && v.userId.toString() === userId.toString()
    );
    if (!video) return errorResponse(res, 404, 'Video not found.');

    return successResponse(res, 200, 'Video retrieved (Dev Mode)', { video });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error retrieving video');
  }
};

/**
 * Update video title/details
 * PATCH /api/v1/videos/:videoId
 */
const updateVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { videoId } = req.params;
    const { title, status } = req.body;

    const updates = {};
    if (title !== undefined) updates.title = title.trim();
    if (status !== undefined) updates.status = status;

    if (mongoose.connection.readyState === 1) {
      const video = await Video.findOneAndUpdate(
        { _id: videoId, userId },
        { $set: updates },
        { new: true, runValidators: true }
      );
      if (!video) return errorResponse(res, 404, 'Video not found.');
      return successResponse(res, 200, 'Video updated successfully', { video });
    }

    const video = devStore.videos.find(
      (v) => v._id.toString() === videoId.toString() && v.userId.toString() === userId.toString()
    );
    if (!video) return errorResponse(res, 404, 'Video not found.');

    if (title !== undefined) video.title = title.trim();
    if (status !== undefined) video.status = status;
    video.updatedAt = new Date().toISOString();

    return successResponse(res, 200, 'Video updated successfully (Dev Mode)', { video });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error updating video');
  }
};

/**
 * Delete video
 * DELETE /api/v1/videos/:videoId
 */
const deleteVideo = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { videoId } = req.params;

    let video = null;
    if (mongoose.connection.readyState === 1) {
      video = await Video.findOneAndDelete({ _id: videoId, userId });
    } else {
      const idx = devStore.videos.findIndex(
        (v) => v._id.toString() === videoId.toString() && v.userId.toString() === userId.toString()
      );
      if (idx !== -1) {
        video = devStore.videos[idx];
        devStore.videos.splice(idx, 1);
      }
    }

    if (!video) return errorResponse(res, 404, 'Video not found.');

    if (video.videoUrl && video.videoUrl.startsWith('/uploads/')) {
      const localVideoPath = path.join(__dirname, '..', video.videoUrl);
      if (fs.existsSync(localVideoPath)) fs.unlinkSync(localVideoPath);
    }

    return successResponse(res, 200, 'Video deleted successfully');
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error deleting video');
  }
};

module.exports = {
  getVideos,
  getVideoById,
  updateVideo,
  deleteVideo
};
