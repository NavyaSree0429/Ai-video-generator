const fs = require('fs');
const mongoose = require('mongoose');
const Media = require('../models/Media');
const Project = require('../models/Project');
const devStore = require('../utils/devMemoryStore');
const { cloudinary, isCloudinaryConfigured } = require('../config/storage');
const { successResponse, errorResponse } = require('../utils/apiResponse');

const verifyProjectOwnership = async (projectId, userId) => {
  if (!projectId) return true;
  if (mongoose.connection.readyState === 1) {
    const proj = await Project.findOne({ _id: projectId, userId });
    return Boolean(proj);
  }
  return devStore.projects.some(
    (p) => p._id.toString() === projectId.toString() && p.userId.toString() === userId.toString()
  );
};

/**
 * Upload reference image
 * POST /api/v1/media/images
 */
const uploadMediaImage = async (req, res) => {
  try {
    if (!req.file) {
      return errorResponse(res, 400, 'Please attach an image file (JPG, PNG, or WEBP).');
    }

    const userId = req.user._id || req.user.id;
    const { projectId } = req.body;

    if (projectId) {
      const ownsProject = await verifyProjectOwnership(projectId, userId);
      if (!ownsProject) {
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        return errorResponse(res, 404, 'Referenced project not found.');
      }
    }

    let storageReference = `/uploads/images/${req.file.filename}`;

    if (isCloudinaryConfigured) {
      try {
        const result = await cloudinary.uploader.upload(req.file.path, {
          folder: 'ai-video-studio/images',
          resource_type: 'image'
        });
        if (result?.secure_url) {
          storageReference = result.secure_url;
        }
      } catch (cloudErr) {
        console.warn('[Media] Cloudinary upload fallback to local:', cloudErr.message);
      }
    }

    const payload = {
      userId,
      projectId: projectId || null,
      fileName: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      mediaType: 'image',
      storageReference,
      localPath: req.file.path
    };

    let mediaDoc;
    if (mongoose.connection.readyState === 1) {
      mediaDoc = await Media.create(payload);
    } else {
      mediaDoc = {
        _id: new mongoose.Types.ObjectId().toString(),
        ...payload,
        createdAt: new Date().toISOString()
      };
      devStore.media.unshift(mediaDoc);
    }

    return successResponse(res, 201, 'Image uploaded successfully', {
      mediaId: mediaDoc._id,
      fileName: mediaDoc.originalName,
      mediaType: mediaDoc.mediaType,
      storageReference: mediaDoc.storageReference
    });
  } catch (error) {
    console.error('[Upload Media Error]', error);
    return errorResponse(res, 500, error.message || 'Error uploading image');
  }
};

/**
 * Delete uploaded media
 * DELETE /api/v1/media/:mediaId
 */
const deleteMedia = async (req, res) => {
  try {
    const { mediaId } = req.params;
    const userId = req.user._id || req.user.id;

    let mediaDoc = null;
    if (mongoose.connection.readyState === 1) {
      mediaDoc = await Media.findOneAndDelete({ _id: mediaId, userId });
    } else {
      const idx = devStore.media.findIndex(
        (m) => m._id.toString() === mediaId.toString() && m.userId.toString() === userId.toString()
      );
      if (idx !== -1) {
        mediaDoc = devStore.media[idx];
        devStore.media.splice(idx, 1);
      }
    }

    if (!mediaDoc) {
      return errorResponse(res, 404, 'Media file not found.');
    }

    if (mediaDoc.localPath && fs.existsSync(mediaDoc.localPath)) {
      fs.unlinkSync(mediaDoc.localPath);
    }

    return successResponse(res, 200, 'Media deleted successfully');
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error deleting media');
  }
};

const uploadMediaAudio = async (req, res) => {
  try {
    if (!req.file) {
      return errorResponse(res, 400, 'Please attach an audio file (MP3, WAV, AAC, M4A, or OGG).');
    }

    const userId = req.user._id || req.user.id;
    const storageReference = `/uploads/audio/${req.file.filename}`;
    const payload = {
      userId,
      projectId: req.body.projectId || null,
      fileName: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      mediaType: 'audio',
      storageReference,
      localPath: req.file.path
    };

    let mediaDoc;
    if (mongoose.connection.readyState === 1) {
      mediaDoc = await Media.create(payload);
    } else {
      mediaDoc = {
        _id: new mongoose.Types.ObjectId().toString(),
        ...payload,
        createdAt: new Date().toISOString()
      };
      devStore.media.unshift(mediaDoc);
    }

    return successResponse(res, 201, 'Audio uploaded successfully', {
      mediaId: mediaDoc._id,
      fileName: mediaDoc.originalName,
      mediaType: 'audio',
      storageReference: mediaDoc.storageReference
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error uploading audio');
  }
};

const uploadMediaSubtitle = async (req, res) => {
  try {
    if (!req.file) {
      return errorResponse(res, 400, 'Please attach a subtitle file (.srt or .vtt).');
    }

    const userId = req.user._id || req.user.id;
    const storageReference = `/uploads/subtitles/${req.file.filename}`;
    const payload = {
      userId,
      projectId: req.body.projectId || null,
      fileName: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype || 'text/plain',
      size: req.file.size,
      mediaType: 'subtitle',
      storageReference,
      localPath: req.file.path
    };

    let mediaDoc;
    if (mongoose.connection.readyState === 1) {
      mediaDoc = await Media.create(payload);
    } else {
      mediaDoc = {
        _id: new mongoose.Types.ObjectId().toString(),
        ...payload,
        createdAt: new Date().toISOString()
      };
      devStore.media.unshift(mediaDoc);
    }

    return successResponse(res, 201, 'Subtitle file uploaded successfully', {
      mediaId: mediaDoc._id,
      fileName: mediaDoc.originalName,
      mediaType: 'subtitle',
      storageReference: mediaDoc.storageReference
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error uploading subtitle');
  }
};

module.exports = {
  uploadMediaImage,
  uploadMediaAudio,
  uploadMediaSubtitle,
  deleteMedia
};
