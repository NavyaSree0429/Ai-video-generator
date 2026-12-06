const mongoose = require('mongoose');

const generationJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    projectTitle: {
      type: String,
      default: 'Untitled Project'
    },
    videoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Video',
      default: null
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIProvider',
      default: null
    },
    providerName: {
      type: String,
      default: 'Pollinations.ai'
    },
    jobType: {
      type: String,
      required: true,
      enum: ['text-to-video', 'image-to-video', 'long-video', 'video-export'],
      default: 'text-to-video'
    },
    title: {
      type: String,
      default: 'AI Video Generation'
    },
    prompt: {
      type: String,
      default: ''
    },
    mediaId: {
      type: String,
      default: null
    },
    language: {
      type: String,
      enum: ['Telugu', 'English'],
      default: 'English'
    },
    aspectRatio: {
      type: String,
      enum: ['9:16', '16:9', '1:1'],
      default: '9:16'
    },
    duration: {
      type: Number,
      default: 30
    },
    voiceoverEnabled: {
      type: Boolean,
      default: true
    },
    captionsEnabled: {
      type: Boolean,
      default: true
    },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'queued', 'processing', 'completed', 'failed', 'paused', 'cancelled'],
      default: 'queued'
    },
    progress: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 0
    },
    statusMessage: {
      type: String,
      default: 'Queued for free-tier AI generation'
    },
    attempts: {
      type: Number,
      required: true,
      default: 0
    },
    maxAttempts: {
      type: Number,
      default: 3
    },
    errorMessage: {
      type: String,
      default: null
    },
    startedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.models.GenerationJob || mongoose.model('GenerationJob', generationJobSchema);
