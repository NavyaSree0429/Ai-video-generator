const mongoose = require('mongoose');

const aiProviderSchema = new mongoose.Schema(
  {
    providerName: {
      type: String,
      required: [true, 'Provider name is required'],
      unique: true,
      trim: true
    },
    providerType: {
      type: String,
      required: true,
      enum: ['cloud-ai', 'tts', 'llm'],
      default: 'cloud-ai'
    },
    taskLabel: {
      type: String,
      default: 'Video & Image'
    },
    enabled: {
      type: Boolean,
      required: true,
      default: true
    },
    freeTierEligible: {
      type: Boolean,
      required: true,
      default: true
    },
    supportedTasks: {
      type: [String],
      required: true,
      default: []
    },
    availabilityStatus: {
      type: String,
      required: true,
      enum: ['available', 'unavailable', 'maintenance', 'disabled'],
      default: 'available'
    },
    quotaStatus: {
      type: String,
      required: true,
      enum: ['available', 'low', 'exhausted', 'unknown'],
      default: 'available'
    },
    quotaLabel: {
      type: String,
      default: 'Available'
    },
    quotaPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 100
    },
    lastCheckedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.models.AIProvider || mongoose.model('AIProvider', aiProviderSchema);
