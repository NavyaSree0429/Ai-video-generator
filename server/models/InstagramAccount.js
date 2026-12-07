const mongoose = require('mongoose');

const instagramAccountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },
    instagramUserId: {
      type: String,
      required: true,
      trim: true
    },
    username: {
      type: String,
      required: true,
      trim: true
    },
    accountType: {
      type: String,
      default: 'CREATOR',
      enum: ['CREATOR', 'BUSINESS', 'PERSONAL']
    },
    accessTokenEncrypted: {
      type: String,
      required: true,
      select: false
    },
    tokenExpiresAt: {
      type: Date,
      required: true
    },
    isConnected: {
      type: Boolean,
      default: true
    },
    mode: {
      type: String,
      enum: ['mock', 'live'],
      default: 'mock'
    },
    connectedAt: {
      type: Date,
      default: Date.now
    },
    lastSyncedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: { createdAt: false, updatedAt: true }
  }
);

module.exports =
  mongoose.models.InstagramAccount ||
  mongoose.model('InstagramAccount', instagramAccountSchema);
