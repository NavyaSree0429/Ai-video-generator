const mongoose = require('mongoose');
const InstagramAccount = require('../models/InstagramAccount');
const PublishJob = require('../models/PublishJob');
const Video = require('../models/Video');
const User = require('../models/User');
const devStore = require('../utils/devMemoryStore');
const { encryptToken, decryptToken } = require('../utils/encryptToken');
const metaClient = require('../integrations/instagram/metaClient');

const MAX_PUBLISH_ATTEMPTS = 3;
let schedulerHandle = null;
let isTickRunning = false;

const isDbConnected = () => mongoose.connection.readyState === 1;

const generateObjectIdString = () => new mongoose.Types.ObjectId().toString();

const formatCaptionWithHashtags = (caption = '', hashtags = []) => {
  const cleanCaption = String(caption || '').trim();
  const formattedTags = (Array.isArray(hashtags) ? hashtags : [])
    .map((t) => String(t || '').trim())
    .filter(Boolean)
    .map((t) => (t.startsWith('#') ? t : `#${t}`));

  const combined =
    formattedTags.length > 0
      ? `${cleanCaption}${cleanCaption ? '\n\n' : ''}${formattedTags.join(' ')}`
      : cleanCaption;

  return combined.slice(0, 2200);
};

const getAutoPublishPreference = async (userId) => {
  if (isDbConnected()) {
    const user = await User.findById(userId).select('autoPublishEnabled');
    return Boolean(user?.autoPublishEnabled);
  }
  return Boolean(devStore.userPreferences.get(String(userId))?.autoPublishEnabled);
};

const setAutoPublishPreference = async (userId, enabled) => {
  const normalized = Boolean(enabled);
  if (isDbConnected()) {
    await User.findByIdAndUpdate(userId, { autoPublishEnabled: normalized });
    return normalized;
  }
  const existing = devStore.userPreferences.get(String(userId)) || {};
  devStore.userPreferences.set(String(userId), {
    ...existing,
    autoPublishEnabled: normalized
  });
  return normalized;
};

const sanitizeAccount = (account) => {
  if (!account) return null;
  const plain = typeof account.toObject === 'function' ? account.toObject() : { ...account };
  delete plain.accessTokenEncrypted;
  return {
    id: plain._id,
    _id: plain._id,
    userId: plain.userId,
    instagramUserId: plain.instagramUserId,
    username: plain.username,
    accountType: plain.accountType || 'CREATOR',
    tokenExpiresAt: plain.tokenExpiresAt,
    isConnected: Boolean(plain.isConnected),
    mode: plain.mode || (metaClient.isMockMode() ? 'mock' : 'live'),
    connectedAt: plain.connectedAt,
    lastSyncedAt: plain.lastSyncedAt || plain.updatedAt || plain.connectedAt
  };
};

const findAccountForUser = async (userId, { includeEncryptedToken = false } = {}) => {
  if (isDbConnected()) {
    const query = InstagramAccount.findOne({ userId, isConnected: true });
    if (includeEncryptedToken) {
      query.select('+accessTokenEncrypted');
    }
    return await query;
  }
  return (
    devStore.instagramAccounts.find(
      (acc) => String(acc.userId) === String(userId) && acc.isConnected
    ) || null
  );
};

const upsertAccountForUser = async (userId, accountPayload) => {
  const {
    instagramUserId,
    username,
    accountType = 'CREATOR',
    accessToken,
    expiresInSeconds = 60 * 24 * 60 * 60,
    mode = 'mock'
  } = accountPayload;

  const accessTokenEncrypted = encryptToken(accessToken);
  const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  const now = new Date();

  if (isDbConnected()) {
    const updated = await InstagramAccount.findOneAndUpdate(
      { userId },
      {
        userId,
        instagramUserId,
        username,
        accountType,
        accessTokenEncrypted,
        tokenExpiresAt,
        isConnected: true,
        mode,
        connectedAt: now,
        lastSyncedAt: now
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return sanitizeAccount(updated);
  }

  const idx = devStore.instagramAccounts.findIndex(
    (acc) => String(acc.userId) === String(userId)
  );
  const record = {
    _id: idx >= 0 ? devStore.instagramAccounts[idx]._id : generateObjectIdString(),
    userId: String(userId),
    instagramUserId,
    username,
    accountType,
    accessTokenEncrypted,
    tokenExpiresAt: tokenExpiresAt.toISOString(),
    isConnected: true,
    mode,
    connectedAt: now.toISOString(),
    lastSyncedAt: now.toISOString(),
    updatedAt: now.toISOString()
  };

  if (idx >= 0) {
    devStore.instagramAccounts[idx] = record;
  } else {
    devStore.instagramAccounts.push(record);
  }
  return sanitizeAccount(record);
};

const disconnectAccountForUser = async (userId) => {
  if (isDbConnected()) {
    await InstagramAccount.findOneAndDelete({ userId });
    return true;
  }
  const idx = devStore.instagramAccounts.findIndex(
    (acc) => String(acc.userId) === String(userId)
  );
  if (idx >= 0) {
    devStore.instagramAccounts.splice(idx, 1);
  }
  return true;
};

const findVideoForUser = async (videoId, userId) => {
  if (isDbConnected()) {
    return await Video.findOne({ _id: videoId, userId });
  }
  return (
    devStore.videos.find(
      (v) => String(v._id) === String(videoId) && String(v.userId) === String(userId)
    ) || null
  );
};

const hasActiveOrPublishedJob = async (userId, videoId) => {
  const blockingStatuses = ['scheduled', 'processing', 'published'];
  if (isDbConnected()) {
    return await PublishJob.findOne({
      userId,
      videoId,
      status: { $in: blockingStatuses }
    });
  }
  return (
    devStore.publishJobs.find(
      (job) =>
        String(job.userId) === String(userId) &&
        String(job.videoId) === String(videoId) &&
        blockingStatuses.includes(job.status)
    ) || null
  );
};

const findPublishJobById = async (jobId, userId) => {
  if (isDbConnected()) {
    return await PublishJob.findOne({ _id: jobId, userId });
  }
  return (
    devStore.publishJobs.find(
      (job) => String(job._id) === String(jobId) && String(job.userId) === String(userId)
    ) || null
  );
};

const updatePublishJobRecord = async (jobId, updates) => {
  if (isDbConnected()) {
    return await PublishJob.findByIdAndUpdate(jobId, updates, { new: true });
  }
  const job = devStore.publishJobs.find((j) => String(j._id) === String(jobId));
  if (!job) return null;
  Object.assign(job, updates, { updatedAt: new Date().toISOString() });
  return job;
};

const createPublishJobRecord = async (payload) => {
  if (isDbConnected()) {
    return await PublishJob.create(payload);
  }
  const now = new Date().toISOString();
  const job = {
    _id: generateObjectIdString(),
    ...payload,
    attemptCount: payload.attemptCount || 0,
    instagramMediaId: payload.instagramMediaId || null,
    errorMessage: payload.errorMessage || null,
    publishedAt: payload.publishedAt || null,
    createdAt: now,
    updatedAt: now
  };
  devStore.publishJobs.unshift(job);
  return job;
};

/**
 * Executes a single PublishJob (manual, automatic, or due scheduled job).
 */
const executePublishJob = async (jobId) => {
  let job = isDbConnected()
    ? await PublishJob.findById(jobId)
    : devStore.publishJobs.find((j) => String(j._id) === String(jobId));

  if (!job) {
    throw new Error('Publish job not found.');
  }

  if (job.status === 'published' || job.status === 'cancelled') {
    return job;
  }

  if ((job.attemptCount || 0) >= MAX_PUBLISH_ATTEMPTS) {
    return await updatePublishJobRecord(job._id, {
      status: 'failed',
      errorMessage: `Maximum retry limit (${MAX_PUBLISH_ATTEMPTS}) reached.`
    });
  }

  job = await updatePublishJobRecord(job._id, {
    status: 'processing',
    attemptCount: (job.attemptCount || 0) + 1,
    errorMessage: null
  });

  try {
    const account = await findAccountForUser(job.userId, { includeEncryptedToken: true });
    if (!account || !account.isConnected) {
      throw new Error('No connected Instagram Creator account found.');
    }

    if (account.tokenExpiresAt && new Date(account.tokenExpiresAt) <= new Date()) {
      throw new Error('Instagram OAuth token has expired. Please reconnect your account.');
    }

    const accessToken = decryptToken(account.accessTokenEncrypted);
    const video = await findVideoForUser(job.videoId, job.userId);
    if (!video) {
      throw new Error('Target video could not be found.');
    }
    if (video.status !== 'completed') {
      throw new Error('Only completed videos can be published to Instagram.');
    }

    const combinedCaption = formatCaptionWithHashtags(job.caption, job.hashtags);
    const publishResult = await metaClient.publishReelContainer({
      instagramUserId: account.instagramUserId,
      accessToken,
      videoUrl: video.videoUrl,
      caption: combinedCaption
    });

    return await updatePublishJobRecord(job._id, {
      status: 'published',
      instagramMediaId: publishResult.instagramMediaId,
      publishedAt: new Date().toISOString(),
      errorMessage: null
    });
  } catch (error) {
    return await updatePublishJobRecord(job._id, {
      status: 'failed',
      errorMessage: error.message || 'Instagram publish failed.'
    });
  }
};

/**
 * Checks for scheduled jobs whose scheduledAt timestamp has passed and executes them.
 */
const processDueScheduledJobs = async () => {
  if (isTickRunning) return;
  isTickRunning = true;

  try {
    const now = new Date();
    let dueJobs = [];

    if (isDbConnected()) {
      dueJobs = await PublishJob.find({
        status: 'scheduled',
        scheduledAt: { $lte: now }
      }).sort({ scheduledAt: 1 });
    } else {
      dueJobs = devStore.publishJobs.filter(
        (job) =>
          job.status === 'scheduled' &&
          job.scheduledAt &&
          new Date(job.scheduledAt) <= now
      );
    }

    for (const job of dueJobs) {
      await executePublishJob(job._id);
    }
  } catch (err) {
    console.error('[PublishScheduler] Tick error:', err.message);
  } finally {
    isTickRunning = false;
  }
};

const startPublishScheduler = (intervalMs = 15000) => {
  if (schedulerHandle) return schedulerHandle;
  schedulerHandle = setInterval(() => {
    processDueScheduledJobs();
  }, intervalMs);
  if (typeof schedulerHandle.unref === 'function') {
    schedulerHandle.unref();
  }
  console.log(`[PublishScheduler] Background scheduler started (${intervalMs / 1000}s interval)`);
  return schedulerHandle;
};

const stopPublishScheduler = () => {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
    console.log('[PublishScheduler] Background scheduler stopped');
  }
};

module.exports = {
  MAX_PUBLISH_ATTEMPTS,
  isDbConnected,
  formatCaptionWithHashtags,
  getAutoPublishPreference,
  setAutoPublishPreference,
  sanitizeAccount,
  findAccountForUser,
  upsertAccountForUser,
  disconnectAccountForUser,
  findVideoForUser,
  hasActiveOrPublishedJob,
  findPublishJobById,
  createPublishJobRecord,
  updatePublishJobRecord,
  executePublishJob,
  processDueScheduledJobs,
  startPublishScheduler,
  stopPublishScheduler
};
