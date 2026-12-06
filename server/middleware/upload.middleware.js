const fs = require('fs');
const path = require('path');
const multer = require('multer');

const IMAGES_DIR = path.join(__dirname, '..', 'uploads', 'images');
const AUDIO_DIR = path.join(__dirname, '..', 'uploads', 'audio');
const SUBTITLES_DIR = path.join(__dirname, '..', 'uploads', 'subtitles');

[IMAGES_DIR, AUDIO_DIR, SUBTITLES_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const createDiskStorage = (targetDir, prefix) =>
  multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const uniqueSuffix = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
      cb(null, `${prefix}_${uniqueSuffix}${ext}`);
    }
  });

const imageFileFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Invalid image format. Only JPG, PNG, and WEBP files are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const audioFileFilter = (req, file, cb) => {
  const allowedMimes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/ogg', 'audio/mp4'];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (allowedMimes.includes(file.mimetype) || ['.mp3', '.wav', '.aac', '.m4a', '.ogg'].includes(ext)) {
    cb(null, true);
  } else {
    const err = new Error('Invalid audio format. Only MP3, WAV, AAC, M4A, and OGG files are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const subtitleFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (['.srt', '.vtt'].includes(ext) || file.mimetype === 'text/plain' || file.mimetype === 'application/x-subrip') {
    cb(null, true);
  } else {
    const err = new Error('Invalid subtitle format. Only .srt and .vtt files are allowed.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const uploadImage = multer({
  storage: createDiskStorage(IMAGES_DIR, 'img'),
  fileFilter: imageFileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }
});

const uploadAudio = multer({
  storage: createDiskStorage(AUDIO_DIR, 'aud'),
  fileFilter: audioFileFilter,
  limits: { fileSize: 20 * 1024 * 1024 }
});

const uploadSubtitle = multer({
  storage: createDiskStorage(SUBTITLES_DIR, 'sub'),
  fileFilter: subtitleFileFilter,
  limits: { fileSize: 2 * 1024 * 1024 }
});

module.exports = {
  uploadImage,
  uploadAudio,
  uploadSubtitle
};
