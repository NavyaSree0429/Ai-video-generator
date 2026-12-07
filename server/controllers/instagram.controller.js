const mongoose = require('mongoose');
const PublishJob = require('../models/PublishJob');
const devStore = require('../utils/devMemoryStore');
const { successResponse, errorResponse } = require('../utils/apiResponse');
const metaClient = require('../integrations/instagram/metaClient');
const worker = require('../services/publishingWorker.service');

const getClientBaseUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

/**
 * GET /api/v1/instagram/connect
 * Starts Meta OAuth 2.0 flow (or Developer Sandbox mock redirect) with CSRF state.
 */
const connectInstagram = async (req, res) => {
  try {
    const state = metaClient.createOAuthState(req.user._id);
    const protocol = req.protocol || 'http';
    const host = req.get('host');
    const dynamicCallback =
      host && metaClient.isMockMode()
        ? `${protocol}://${host}/api/v1/instagram/callback`
        : null;

    const authorizationUrl = metaClient.buildAuthorizationUrl(state, dynamicCallback);

    return successResponse(res, 200, 'Instagram authorization URL generated.', {
      authorizationUrl,
      state,
      mockMode: metaClient.isMockMode()
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to initiate Instagram connection.');
  }
};

/**
 * GET /api/v1/instagram/callback
 * Validates OAuth state, exchanges code for access token, encrypts & persists account.
 */
const oauthCallback = async (req, res) => {
  const clientUrl = getClientBaseUrl();
  const wantsJson = req.query.mode === 'json';

  try {
    const { code, state, error, error_description: errorDescription } = req.query;

    if (error) {
      const reason = errorDescription || error;
      if (wantsJson) {
        return errorResponse(res, 400, `Instagram OAuth denied: ${reason}`);
      }
      return res.redirect(`${clientUrl}/instagram?connection=error&reason=${encodeURIComponent(reason)}`);
    }

    const stateCheck = metaClient.verifyOAuthState(state);
    if (!stateCheck.valid) {
      if (wantsJson) {
        return errorResponse(res, 400, stateCheck.reason);
      }
      return res.redirect(`${clientUrl}/instagram?connection=error&reason=${encodeURIComponent(stateCheck.reason)}`);
    }

    const creatorProfile = await metaClient.exchangeCodeForCreatorAccount(code);
    const account = await worker.upsertAccountForUser(stateCheck.userId, creatorProfile);

    if (wantsJson) {
      return successResponse(res, 200, 'Instagram Creator account connected.', {
        connected: true,
        account
      });
    }

    return res.redirect(`${clientUrl}/instagram?connection=success`);
  } catch (err) {
    if (wantsJson) {
      return errorResponse(res, 500, err.message || 'OAuth callback failed.');
    }
    return res.redirect(
      `${clientUrl}/instagram?connection=error&reason=${encodeURIComponent(err.message || 'OAuth callback failed')}`
    );
  }
};

/**
 * GET /api/v1/instagram/account
 */
const getAccount = async (req, res) => {
  try {
    const account = await worker.findAccountForUser(req.user._id);
    const autoPublishEnabled = await worker.getAutoPublishPreference(req.user._id);

    return successResponse(res, 200, 'Instagram account status fetched.', {
      connected: Boolean(account),
      account: worker.sanitizeAccount(account),
      autoPublishEnabled,
      mockMode: metaClient.isMockMode()
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to retrieve Instagram account.');
  }
};

/**
 * DELETE /api/v1/instagram/account
 */
const disconnectAccount = async (req, res) => {
  try {
    await worker.disconnectAccountForUser(req.user._id);
    await worker.setAutoPublishPreference(req.user._id, false);

    return successResponse(res, 200, 'Instagram account disconnected.', {
      connected: false,
      autoPublishEnabled: false
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to disconnect Instagram account.');
  }
};

/**
 * GET /api/v1/instagram/status
 */
const getStatus = async (req, res) => {
  try {
    const account = await worker.findAccountForUser(req.user._id);
    const autoPublishEnabled = await worker.getAutoPublishPreference(req.user._id);
    const sanitized = worker.sanitizeAccount(account);

    let daysRemaining = 0;
    let tokenValid = false;
    if (sanitized?.tokenExpiresAt) {
      const diffMs = new Date(sanitized.tokenExpiresAt).getTime() - Date.now();
      daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      tokenValid = diffMs > 0;
    }

    return successResponse(res, 200, 'Instagram integration status retrieved.', {
      connected: Boolean(sanitized),
      account: sanitized,
      tokenValid,
      daysRemaining,
      autoPublishEnabled,
      mockMode: metaClient.isMockMode(),
      rateLimitStatus: {
        dailyReelQuota: 25,
        status: 'healthy'
      }
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to fetch Instagram status.');
  }
};

/**
 * POST /api/v1/instagram/publish
 * Publishes an approved completed video immediately (manual or automatic opt-in).
 */
const publishNow = async (req, res) => {
  try {
    const {
      videoId,
      caption = '',
      hashtags = [],
      publishType = 'manual',
      idempotencyKey = null
    } = req.body;

    if (!videoId) {
      return errorResponse(res, 400, 'videoId is required.');
    }

    if (!['manual', 'automatic'].includes(publishType)) {
      return errorResponse(res, 400, 'publishType must be manual or automatic for immediate publishing.');
    }

    const account = await worker.findAccountForUser(req.user._id);
    if (!account) {
      return errorResponse(res, 400, 'Please connect an Instagram Creator account before publishing.');
    }

    if (publishType === 'automatic') {
      const enabled = await worker.getAutoPublishPreference(req.user._id);
      if (!enabled) {
        return errorResponse(
          res,
          403,
          'Automatic publishing is disabled. Please enable it with explicit consent in Instagram settings.'
        );
      }
    }

    const video = await worker.findVideoForUser(videoId, req.user._id);
    if (!video) {
      return errorResponse(res, 404, 'Video not found.');
    }
    if (video.status !== 'completed') {
      return errorResponse(res, 400, 'Only completed videos can be published to Instagram.');
    }

    const existingBlocking = await worker.hasActiveOrPublishedJob(req.user._id, videoId);
    if (existingBlocking) {
      return errorResponse(
        res,
        409,
        `Duplicate publish prevented: video already has a ${existingBlocking.status} publish job.`
      );
    }

    const job = await worker.createPublishJobRecord({
      userId: req.user._id,
      videoId: video._id,
      instagramAccountId: account._id,
      videoTitle: video.title || 'Untitled Reel',
      caption: String(caption || video.caption || '').slice(0, 2200),
      hashtags: Array.isArray(hashtags) ? hashtags : video.hashtags || [],
      publishType,
      scheduledAt: null,
      status: 'processing',
      idempotencyKey
    });

    // Execute async Reel publish worker
    setImmediate(() => {
      worker.executePublishJob(job._id).catch((err) => {
        console.error('[InstagramController] Async publish error:', err.message);
      });
    });

    return successResponse(res, 202, 'Instagram Reel publish job queued.', {
      publishJobId: job._id,
      status: job.status,
      job
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to trigger Instagram publish.');
  }
};

/**
 * POST /api/v1/instagram/schedule
 * Schedules an approved completed video for future publishing.
 */
const schedulePost = async (req, res) => {
  try {
    const {
      videoId,
      caption = '',
      hashtags = [],
      scheduledAt,
      timezone = 'Asia/Kolkata',
      idempotencyKey = null
    } = req.body;

    if (!videoId || !scheduledAt) {
      return errorResponse(res, 400, 'videoId and scheduledAt are required.');
    }

    const targetDate = new Date(scheduledAt);
    if (Number.isNaN(targetDate.getTime()) || targetDate <= new Date()) {
      return errorResponse(res, 400, 'scheduledAt must be a valid future date/time.');
    }

    const account = await worker.findAccountForUser(req.user._id);
    if (!account) {
      return errorResponse(res, 400, 'Please connect an Instagram Creator account before scheduling.');
    }

    const video = await worker.findVideoForUser(videoId, req.user._id);
    if (!video) {
      return errorResponse(res, 404, 'Video not found.');
    }
    if (video.status !== 'completed') {
      return errorResponse(res, 400, 'Only completed videos can be scheduled for Instagram.');
    }

    const existingBlocking = await worker.hasActiveOrPublishedJob(req.user._id, videoId);
    if (existingBlocking) {
      return errorResponse(
        res,
        409,
        `Duplicate schedule prevented: video already has a ${existingBlocking.status} publish job.`
      );
    }

    const job = await worker.createPublishJobRecord({
      userId: req.user._id,
      videoId: video._id,
      instagramAccountId: account._id,
      videoTitle: video.title || 'Untitled Reel',
      caption: String(caption || video.caption || '').slice(0, 2200),
      hashtags: Array.isArray(hashtags) ? hashtags : video.hashtags || [],
      publishType: 'scheduled',
      scheduledAt: targetDate.toISOString(),
      timezone,
      status: 'scheduled',
      idempotencyKey
    });

    return successResponse(res, 201, 'Instagram Reel scheduled successfully.', {
      publishJobId: job._id,
      status: job.status,
      job
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to schedule Instagram Reel.');
  }
};

/**
 * POST /api/v1/instagram/automatic-publishing
 * Toggles explicit opt-in permission for automatic publishing.
 */
const toggleAutomaticPublishing = async (req, res) => {
  try {
    const { enabled, consentConfirmed } = req.body;

    if (typeof enabled !== 'boolean') {
      return errorResponse(res, 400, 'enabled (boolean) is required.');
    }

    if (enabled && consentConfirmed !== true) {
      return errorResponse(
        res,
        400,
        'Explicit opt-in confirmation (consentConfirmed: true) is required to enable automatic publishing.'
      );
    }

    const autoPublishEnabled = await worker.setAutoPublishPreference(req.user._id, enabled);

    return successResponse(
      res,
      200,
      autoPublishEnabled
        ? 'Automatic publishing mode enabled.'
        : 'Automatic publishing mode disabled.',
      { autoPublishEnabled }
    );
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to update automatic publishing preference.');
  }
};

/**
 * GET /api/v1/instagram/publishing-history
 */
const getPublishingHistory = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const statusFilter = req.query.status;

    let allUserJobs = [];
    if (worker.isDbConnected()) {
      allUserJobs = await PublishJob.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .lean();
    } else {
      allUserJobs = devStore.publishJobs
        .filter((j) => String(j.userId) === String(req.user._id))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const summary = {
      published: 0,
      scheduled: 0,
      processing: 0,
      failed: 0,
      cancelled: 0,
      total: allUserJobs.length
    };
    for (const job of allUserJobs) {
      if (summary[job.status] !== undefined) {
        summary[job.status] += 1;
      }
    }

    const filtered =
      statusFilter && statusFilter !== 'all' && statusFilter !== 'All'
        ? allUserJobs.filter((j) => j.status === statusFilter)
        : allUserJobs;

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return successResponse(res, 200, 'Publishing history fetched.', {
      items,
      summary,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages
      }
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to fetch publishing history.');
  }
};

/**
 * GET /api/v1/instagram/publish-jobs/:jobId
 */
const getPublishJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    if (worker.isDbConnected() && !mongoose.Types.ObjectId.isValid(jobId)) {
      return errorResponse(res, 400, 'Invalid publish job ID.');
    }

    const job = await worker.findPublishJobById(jobId, req.user._id);
    if (!job) {
      return errorResponse(res, 404, 'Publish job not found.');
    }

    return successResponse(res, 200, 'Publish job retrieved.', { job });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to fetch publish job.');
  }
};

/**
 * POST /api/v1/instagram/publish-jobs/:jobId/cancel
 */
const cancelPublishJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = await worker.findPublishJobById(jobId, req.user._id);
    if (!job) {
      return errorResponse(res, 404, 'Publish job not found.');
    }

    if (!['scheduled', 'draft'].includes(job.status)) {
      return errorResponse(res, 400, `Cannot cancel a job with status "${job.status}".`);
    }

    const updated = await worker.updatePublishJobRecord(job._id, {
      status: 'cancelled',
      errorMessage: null
    });

    return successResponse(res, 200, 'Scheduled publish job cancelled.', { job: updated });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to cancel publish job.');
  }
};

/**
 * POST /api/v1/instagram/publish-jobs/:jobId/retry
 */
const retryPublishJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = await worker.findPublishJobById(jobId, req.user._id);
    if (!job) {
      return errorResponse(res, 404, 'Publish job not found.');
    }

    if (job.status !== 'failed') {
      return errorResponse(res, 400, 'Only failed publish jobs can be retried.');
    }

    if ((job.attemptCount || 0) >= worker.MAX_PUBLISH_ATTEMPTS) {
      return errorResponse(
        res,
        400,
        `Maximum retry limit (${worker.MAX_PUBLISH_ATTEMPTS}) reached for this publish job.`
      );
    }

    const account = await worker.findAccountForUser(req.user._id);
    if (!account) {
      return errorResponse(res, 400, 'Please connect an Instagram Creator account before retrying.');
    }

    const updated = await worker.updatePublishJobRecord(job._id, {
      status: 'processing',
      errorMessage: null
    });

    setImmediate(() => {
      worker.executePublishJob(job._id).catch((err) => {
        console.error('[InstagramController] Retry error:', err.message);
      });
    });

    return successResponse(res, 202, 'Publish job retry initiated.', { job: updated });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to retry publish job.');
  }
};

module.exports = {
  connectInstagram,
  oauthCallback,
  getAccount,
  disconnectAccount,
  getStatus,
  publishNow,
  schedulePost,
  toggleAutomaticPublishing,
  getPublishingHistory,
  getPublishJob,
  cancelPublishJob,
  retryPublishJob
};
