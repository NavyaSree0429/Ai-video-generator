const mongoose = require('mongoose');
const PublishJob = require('../models/PublishJob');
const Video = require('../models/Video');
const GenerationJob = require('../models/GenerationJob');
const devStore = require('../utils/devMemoryStore');

const isDbConnected = () => mongoose.connection.readyState === 1;

const getReadSetForUser = (userId) => {
  const key = String(userId);
  if (!devStore.readNotificationIds.has(key)) {
    devStore.readNotificationIds.set(key, new Set());
  }
  return devStore.readNotificationIds.get(key);
};

/**
 * Builds chronological studio notifications from real PublishJob, Video, and GenerationJob events.
 */
const getUserNotifications = async (userId, limit = 15) => {
  let publishJobs = [];
  let videos = [];
  let genJobs = [];

  if (isDbConnected()) {
    [publishJobs, videos, genJobs] = await Promise.all([
      PublishJob.find({ userId }).sort({ updatedAt: -1 }).limit(10).lean(),
      Video.find({ userId }).sort({ updatedAt: -1 }).limit(10).lean(),
      GenerationJob.find({ userId }).sort({ updatedAt: -1 }).limit(10).lean()
    ]);
  } else {
    const uid = String(userId);
    publishJobs = devStore.publishJobs
      .filter((j) => String(j.userId) === uid)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
      .slice(0, 10);
    videos = devStore.videos
      .filter((v) => String(v.userId) === uid)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
      .slice(0, 10);
    genJobs = devStore.generationJobs
      .filter((g) => String(g.userId) === uid)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
      .slice(0, 10);
  }

  const readSet = getReadSetForUser(userId);
  const events = [];

  for (const job of publishJobs) {
    const ts = job.publishedAt || job.updatedAt || job.createdAt;
    if (job.status === 'published') {
      const id = `pub-ok-${job._id}`;
      events.push({
        id,
        category: 'publish',
        severity: 'success',
        title: 'Instagram Reel Published',
        message: `'${job.videoTitle || 'Reel'}' is live (Media ID: ${job.instagramMediaId || 'published'}).`,
        link: '/history',
        createdAt: ts,
        read: readSet.has(id)
      });
    } else if (job.status === 'scheduled') {
      const id = `pub-sched-${job._id}`;
      events.push({
        id,
        category: 'schedule',
        severity: 'warning',
        title: 'Scheduled Reel Queued',
        message: `'${job.videoTitle || 'Reel'}' is scheduled for Instagram publishing.`,
        link: '/history',
        createdAt: ts,
        read: readSet.has(id)
      });
    } else if (job.status === 'failed') {
      const id = `pub-fail-${job._id}`;
      events.push({
        id,
        category: 'error',
        severity: 'error',
        title: 'Publish Retry Required',
        message: `'${job.videoTitle || 'Reel'}' failed to publish. Tap to inspect or retry.`,
        link: '/history',
        createdAt: ts,
        read: readSet.has(id)
      });
    }
  }

  for (const video of videos) {
    if (video.status === 'completed') {
      const id = `vid-done-${video._id}`;
      events.push({
        id,
        category: 'video',
        severity: 'primary',
        title: 'AI Video Render Completed',
        message: `'${video.title}' (${video.aspectRatio || '9:16'} • ${video.duration || 15}s) is ready to edit or publish.`,
        link: `/publishing?videoId=${video._id}`,
        createdAt: video.updatedAt || video.createdAt,
        read: readSet.has(id)
      });
    }
  }

  for (const gj of genJobs) {
    if (gj.status === 'failed') {
      const id = `gen-fail-${gj._id}`;
      events.push({
        id,
        category: 'error',
        severity: 'error',
        title: 'Video Generation Failed',
        message: gj.errorMessage || 'A video generation job encountered an error. You can retry from the Job Queue.',
        link: '/queue',
        createdAt: gj.updatedAt || gj.createdAt,
        read: readSet.has(id)
      });
    }
  }

  events.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  const items = events.slice(0, limit);
  const unreadCount = items.filter((item) => !item.read).length;

  return { items, unreadCount };
};

const markAllRead = async (userId) => {
  const { items } = await getUserNotifications(userId, 50);
  const readSet = getReadSetForUser(userId);
  for (const item of items) {
    readSet.add(item.id);
  }
  return { unreadCount: 0 };
};

const markOneRead = (userId, notificationId) => {
  const readSet = getReadSetForUser(userId);
  if (notificationId) {
    readSet.add(String(notificationId));
  }
  return true;
};

module.exports = {
  getUserNotifications,
  markAllRead,
  markOneRead
};
