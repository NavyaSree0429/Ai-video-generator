const mongoose = require('mongoose');

const sceneSchema = new mongoose.Schema(
  {
    sceneNumber: { type: Number, required: true },
    prompt: { type: String, required: true },
    narration: { type: String, default: '' },
    motionType: { type: String, default: 'zoom_in' },
    duration: { type: Number, default: 5 },
    clipUrl: { type: String, default: '' }
  },
  { _id: false }
);

const videoSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: [true, 'Video title is required'],
      trim: true,
      maxlength: 200
    },
    prompt: {
      type: String,
      default: ''
    },
    videoType: {
      type: String,
      required: true,
      enum: ['short', 'long'],
      default: 'short'
    },
    generationType: {
      type: String,
      required: true,
      enum: ['text-to-video', 'image-to-video'],
      default: 'text-to-video'
    },
    language: {
      type: String,
      required: true,
      enum: ['Telugu', 'English'],
      default: 'English'
    },
    duration: {
      type: Number,
      required: true,
      min: 3,
      max: 600,
      default: 30
    },
    aspectRatio: {
      type: String,
      enum: ['9:16', '16:9', '1:1'],
      default: '9:16'
    },
    resolution: {
      type: String,
      default: '1080x1920'
    },
    videoUrl: {
      type: String,
      default: ''
    },
    originalVideoUrl: {
      type: String,
      default: ''
    },
    thumbnailUrl: {
      type: String,
      default: ''
    },
    providerUsed: {
      type: String,
      default: 'Pollinations.ai'
    },
    narrationText: {
      type: String,
      default: ''
    },
    caption: {
      type: String,
      default: ''
    },
    hashtags: {
      type: [String],
      default: []
    },
    editHistory: {
      type: [
        {
          action: String,
          details: String,
          appliedAt: { type: Date, default: Date.now }
        }
      ],
      default: []
    },
    status: {
      type: String,
      required: true,
      enum: ['processing', 'completed', 'failed', 'archived'],
      default: 'processing'
    },
    captionsEnabled: {
      type: Boolean,
      default: true
    },
    voiceoverEnabled: {
      type: Boolean,
      default: true
    },
    scenes: {
      type: [sceneSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.models.Video || mongoose.model('Video', videoSchema);
