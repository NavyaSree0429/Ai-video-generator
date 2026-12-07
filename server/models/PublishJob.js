const mongoose = require('mongoose');

const publishJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    videoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Video',
      required: true,
      index: true
    },
    instagramAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InstagramAccount',
      required: true
    },
    videoTitle: {
      type: String,
      default: 'Untitled Reel'
    },
    caption: {
      type: String,
      default: '',
      maxlength: 2200
    },
    hashtags: {
      type: [String],
      default: []
    },
    publishType: {
      type: String,
      required: true,
      enum: ['manual', 'automatic', 'scheduled'],
      default: 'manual'
    },
    scheduledAt: {
      type: Date,
      default: null,
      index: true
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata'
    },
    status: {
      type: String,
      required: true,
      enum: ['draft', 'scheduled', 'processing', 'published', 'failed', 'cancelled'],
      default: 'draft',
      index: true
    },
    instagramMediaId: {
      type: String,
      default: null
    },
    errorMessage: {
      type: String,
      default: null
    },
    attemptCount: {
      type: Number,
      default: 0
    },
    idempotencyKey: {
      type: String,
      default: null,
      index: true
    },
    publishedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports =
  mongoose.models.PublishJob || mongoose.model('PublishJob', publishJobSchema);
