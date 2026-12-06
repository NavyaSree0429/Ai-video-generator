const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { ffmpeg, ffmpegPath } = require('../utils/ffmpegHelper');
const { synthesizeVoiceover, cleanupTempTTS } = require('./tts.service');

const UPLOADS_ROOT = path.join(__dirname, '..', 'uploads');
const VIDEOS_DIR = path.join(UPLOADS_ROOT, 'videos');
const THUMBNAILS_DIR = path.join(UPLOADS_ROOT, 'thumbnails');
const TEMP_DIR = path.join(UPLOADS_ROOT, 'temp');

[VIDEOS_DIR, THUMBNAILS_DIR, TEMP_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const resolveLocalPath = (storageUrl) => {
  if (!storageUrl || !storageUrl.startsWith('/uploads/')) return null;
  const fullPath = path.join(__dirname, '..', storageUrl);
  return fs.existsSync(fullPath) ? fullPath : null;
};

const getDimensionsForRatio = (aspectRatio = '9:16', resolutionTier = '720p') => {
  const is1080 = resolutionTier === '1080p';
  if (aspectRatio === '16:9') {
    return is1080
      ? { width: 1920, height: 1080, label: '1920x1080' }
      : { width: 1280, height: 720, label: '1280x720' };
  }
  if (aspectRatio === '1:1') {
    return is1080
      ? { width: 1080, height: 1080, label: '1080x1080' }
      : { width: 720, height: 720, label: '720x720' };
  }
  return is1080
    ? { width: 1080, height: 1920, label: '1080x1920' }
    : { width: 720, height: 1280, label: '720x1280' };
};

const probeMedia = (filePath) => {
  return new Promise((resolve) => {
    if (!filePath || !ffmpegPath || !fs.existsSync(filePath)) {
      return resolve({ duration: 0, hasAudio: false });
    }
    execFile(ffmpegPath, ['-i', filePath], (err, stdout, stderr) => {
      const out = `${stdout || ''}\n${stderr || ''}`;
      const durMatch = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      const duration = durMatch
        ? parseInt(durMatch[1], 10) * 3600 + parseInt(durMatch[2], 10) * 60 + parseFloat(durMatch[3])
        : 0;
      const hasAudio = /Audio:\s*/i.test(out);
      resolve({ duration, hasAudio });
    });
  });
};

const runFFmpegArgs = (args) => {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error('FFmpeg binary is not available.'));
    execFile(ffmpegPath, args, { maxBuffer: 1024 * 1024 * 20 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr?.split('\n').slice(-4).join(' ') || err.message));
      }
      resolve(true);
    });
  });
};

const extractThumbnailAt = (videoPath, timestampSec = 1, suffix = 'edit') => {
  const thumbName = `thumb_${suffix}_${Date.now()}.jpg`;
  const thumbPath = path.join(THUMBNAILS_DIR, thumbName);

  return new Promise((resolve) => {
    const safeSec = Math.max(0, Number(timestampSec) || 0);
    ffmpeg(videoPath)
      .screenshots({
        timestamps: [safeSec],
        filename: thumbName,
        folder: THUMBNAILS_DIR
      })
      .on('end', () => resolve(`/uploads/thumbnails/${thumbName}`))
      .on('error', () => {
        // Retry at 0s if timestamp exceeded video duration
        ffmpeg(videoPath)
          .screenshots({
            timestamps: [0],
            filename: thumbName,
            folder: THUMBNAILS_DIR
          })
          .on('end', () => resolve(`/uploads/thumbnails/${thumbName}`))
          .on('error', () => resolve(fs.existsSync(thumbPath) ? `/uploads/thumbnails/${thumbName}` : ''));
      });
  });
};

const getFontPathEscaped = () => {
  const candidates = [
    'C:/Windows/Fonts/Nirmala.ttc',
    'C:/Windows/Fonts/arial.ttf',
    'C:/Windows/Fonts/segoeui.ttf'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p.replace(/:/g, '\\:');
    }
  }
  return null;
};

const trimVideo = async ({ video, startTime = 0, endTime }) => {
  const inputPath = resolveLocalPath(video.videoUrl);
  if (!inputPath) throw new Error('Source video file not found on disk.');

  const probe = await probeMedia(inputPath);
  const start = Math.max(0, Number(startTime) || 0);
  const end = Math.min(Number(endTime) || probe.duration || 10, probe.duration || 600);
  if (end <= start) {
    throw new Error('End time must be greater than start time.');
  }

  const outName = `edit_trim_${video._id}_${Date.now()}.mp4`;
  const outPath = path.join(VIDEOS_DIR, outName);

  await runFFmpegArgs([
    '-y',
    '-ss', String(start),
    '-to', String(end),
    '-i', inputPath,
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-movflags', '+faststart',
    outPath
  ]);

  const newProbe = await probeMedia(outPath);
  const thumbUrl = await extractThumbnailAt(outPath, 0.5, `trim_${video._id}`);

  return {
    videoUrl: `/uploads/videos/${outName}`,
    thumbnailUrl: thumbUrl || video.thumbnailUrl,
    duration: Math.max(1, Math.round(newProbe.duration || end - start))
  };
};

const cropVideo = async ({ video, aspectRatio = '9:16' }) => {
  const inputPath = resolveLocalPath(video.videoUrl);
  if (!inputPath) throw new Error('Source video file not found on disk.');

  const { width, height, label } = getDimensionsForRatio(aspectRatio, '720p');
  const outName = `edit_crop_${video._id}_${Date.now()}.mp4`;
  const outPath = path.join(VIDEOS_DIR, outName);

  await runFFmpegArgs([
    '-y',
    '-i', inputPath,
    '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},format=yuv420p`,
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-c:a', 'copy',
    '-movflags', '+faststart',
    outPath
  ]);

  const thumbUrl = await extractThumbnailAt(outPath, 0.5, `crop_${video._id}`);

  return {
    videoUrl: `/uploads/videos/${outName}`,
    thumbnailUrl: thumbUrl || video.thumbnailUrl,
    aspectRatio,
    resolution: label
  };
};

const addTextOverlay = async ({ video, text, position = 'bottom', fontSize = 32 }) => {
  const inputPath = resolveLocalPath(video.videoUrl);
  if (!inputPath) throw new Error('Source video file not found on disk.');

  const fontEscaped = getFontPathEscaped();
  if (!fontEscaped) throw new Error('No system font available for text overlay.');

  const textFile = path.join(TEMP_DIR, `overlay_${video._id}_${Date.now()}.txt`);
  fs.writeFileSync(textFile, text.trim(), 'utf8');

  const safeTextFile = textFile.replace(/\\/g, '/').replace(/:/g, '\\:');
  const safeSize = Math.min(Math.max(Number(fontSize) || 32, 16), 64);

  let yExpr = 'h-text_h-72';
  if (position === 'top') yExpr = '64';
  else if (position === 'center') yExpr = '(h-text_h)/2';

  const outName = `edit_text_${video._id}_${Date.now()}.mp4`;
  const outPath = path.join(VIDEOS_DIR, outName);

  try {
    await runFFmpegArgs([
      '-y',
      '-i', inputPath,
      '-vf', `drawtext=fontfile='${fontEscaped}':textfile='${safeTextFile}':fontcolor=white:fontsize=${safeSize}:box=1:boxcolor=black@0.6:boxborderw=14:x=(w-text_w)/2:y=${yExpr}`,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'copy',
      '-movflags', '+faststart',
      outPath
    ]);

    const thumbUrl = await extractThumbnailAt(outPath, 0.5, `text_${video._id}`);
    return {
      videoUrl: `/uploads/videos/${outName}`,
      thumbnailUrl: thumbUrl || video.thumbnailUrl
    };
  } finally {
    if (fs.existsSync(textFile)) fs.unlinkSync(textFile);
  }
};

const formatSrtTime = (seconds) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
};

const buildSrtFromText = (text, totalDuration = 15) => {
  const sentences = text
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = sentences.length > 0 ? sentences : [text.trim()];
  const step = Math.max(2, totalDuration / chunks.length);

  return chunks
    .map((line, idx) => {
      const start = idx * step;
      const end = Math.min(totalDuration, (idx + 1) * step);
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${line}\n`;
    })
    .join('\n');
};

const addSubtitles = async ({ video, language = 'English', subtitleText = '', subtitleFilePath = null, burnIntoVideo = true }) => {
  const inputPath = resolveLocalPath(video.videoUrl);
  if (!inputPath) throw new Error('Source video file not found on disk.');

  const probe = await probeMedia(inputPath);
  const tempSrt = path.join(TEMP_DIR, `sub_${video._id}_${Date.now()}.srt`);
  let cleanupSrt = false;
  let srtToUse = subtitleFilePath;

  try {
    if (!srtToUse || !fs.existsSync(srtToUse)) {
      const rawText = (subtitleText || video.narrationText || video.prompt || video.title || '').trim();
      if (!rawText) throw new Error('Please enter subtitle text or upload an .srt file.');
      const isAlreadySrt = /\d+\s*\n\d{2}:\d{2}:\d{2}/.test(rawText);
      const srtContent = isAlreadySrt ? rawText : buildSrtFromText(rawText, probe.duration || video.duration || 15);
      fs.writeFileSync(tempSrt, srtContent, 'utf8');
      srtToUse = tempSrt;
      cleanupSrt = true;
    }

    if (!burnIntoVideo) {
      return {
        videoUrl: video.videoUrl,
        thumbnailUrl: video.thumbnailUrl,
        captionsEnabled: true,
        language
      };
    }

    const safeSrt = srtToUse.replace(/\\/g, '/').replace(/:/g, '\\:');
    const outName = `edit_sub_${video._id}_${Date.now()}.mp4`;
    const outPath = path.join(VIDEOS_DIR, outName);

    await runFFmpegArgs([
      '-y',
      '-i', inputPath,
      '-vf', `subtitles='${safeSrt}':force_style='FontName=Nirmala UI,FontSize=20,PrimaryColour=&H00FFFFFF,BackColour=&H88000000,BorderStyle=3,Outline=4,Alignment=2,MarginV=34'`,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'copy',
      '-movflags', '+faststart',
      outPath
    ]);

    const thumbUrl = await extractThumbnailAt(outPath, 1, `sub_${video._id}`);
    return {
      videoUrl: `/uploads/videos/${outName}`,
      thumbnailUrl: thumbUrl || video.thumbnailUrl,
      captionsEnabled: true,
      language
    };
  } finally {
    if (cleanupSrt && fs.existsSync(tempSrt)) {
      fs.unlinkSync(tempSrt);
    }
  }
};

const mixOrReplaceAudio = async ({
  video,
  audioFilePath = null,
  audioType = 'background',
  volume = 0.85,
  ttsNarrationText = '',
  language = 'English'
}) => {
  const inputPath = resolveLocalPath(video.videoUrl);
  if (!inputPath) throw new Error('Source video file not found on disk.');

  const probe = await probeMedia(inputPath);
  const safeVol = Math.min(Math.max(Number(volume) ?? 0.85, 0), 2);
  const outName = `edit_aud_${video._id}_${Date.now()}.mp4`;
  const outPath = path.join(VIDEOS_DIR, outName);

  let generatedAudioPath = null;
  let ttsCleanupDir = null;

  try {
    let externalAudio = audioFilePath && fs.existsSync(audioFilePath) ? audioFilePath : null;

    if (!externalAudio && ttsNarrationText.trim()) {
      const tts = await synthesizeVoiceover({
        jobId: `edit_${video._id}_${Date.now()}`,
        text: ttsNarrationText.trim(),
        language
      });
      generatedAudioPath = tts.audioPath;
      ttsCleanupDir = tts.cleanupDir;
      externalAudio = generatedAudioPath;
    }

    if (!externalAudio) {
      // Adjust existing audio track volume cleanly
      if (!probe.hasAudio) {
        throw new Error('Please upload an audio file or enter narration text to add audio.');
      }
      await runFFmpegArgs([
        '-y',
        '-i', inputPath,
        '-c:v', 'copy',
        '-af', `volume=${safeVol}`,
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        outPath
      ]);
    } else if (audioType === 'voiceover' || !probe.hasAudio) {
      // Replace audio track with uploaded audio or newly synthesized voiceover
      await runFFmpegArgs([
        '-y',
        '-i', inputPath,
        '-i', externalAudio,
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'copy',
        '-af', `volume=${safeVol},apad`,
        '-c:a', 'aac',
        '-b:a', '128k',
        '-shortest',
        '-movflags', '+faststart',
        outPath
      ]);
    } else {
      // Mix background audio with existing voiceover
      await runFFmpegArgs([
        '-y',
        '-i', inputPath,
        '-stream_loop', '-1',
        '-i', externalAudio,
        '-filter_complex', `[1:a]volume=${safeVol}[bg];[0:a][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        '-map', '0:v:0',
        '-map', '[aout]',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-shortest',
        '-movflags', '+faststart',
        outPath
      ]);
    }

    return {
      videoUrl: `/uploads/videos/${outName}`,
      voiceoverEnabled: true,
      narrationText: ttsNarrationText.trim() || video.narrationText
    };
  } finally {
    cleanupTempTTS(ttsCleanupDir);
  }
};

const mergeVideos = async ({ primaryVideo, sceneVideos }) => {
  const resolvedPaths = [];
  for (const v of sceneVideos) {
    const p = resolveLocalPath(v.videoUrl);
    if (!p) throw new Error(`Video file missing for "${v.title}"`);
    const info = await probeMedia(p);
    resolvedPaths.push({ path: p, hasAudio: info.hasAudio });
  }

  if (resolvedPaths.length < 2) {
    throw new Error('Select at least 2 videos to merge.');
  }

  const { width, height } = getDimensionsForRatio(primaryVideo.aspectRatio || '9:16', '720p');
  const outName = `edit_merge_${primaryVideo._id}_${Date.now()}.mp4`;
  const outPath = path.join(VIDEOS_DIR, outName);

  const args = ['-y'];
  resolvedPaths.forEach((item) => {
    args.push('-i', item.path);
  });

  const filterParts = [];
  const concatInputs = [];

  resolvedPaths.forEach((item, idx) => {
    filterParts.push(
      `[${idx}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,format=yuv420p[v${idx}]`
    );
    if (item.hasAudio) {
      filterParts.push(`[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo[a${idx}]`);
    } else {
      filterParts.push(`anullsrc=channel_layout=stereo:sample_rate=44100[a${idx}]`);
    }
    concatInputs.push(`[v${idx}][a${idx}]`);
  });

  filterParts.push(`${concatInputs.join('')}concat=n=${resolvedPaths.length}:v=1:a=1[vout][aout]`);

  args.push(
    '-filter_complex', filterParts.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-movflags', '+faststart',
    outPath
  );

  await runFFmpegArgs(args);
  const newProbe = await probeMedia(outPath);
  const thumbUrl = await extractThumbnailAt(outPath, 1, `merge_${primaryVideo._id}`);

  return {
    videoUrl: `/uploads/videos/${outName}`,
    thumbnailUrl: thumbUrl || primaryVideo.thumbnailUrl,
    duration: Math.max(1, Math.round(newProbe.duration))
  };
};

const exportVideoFile = async ({
  video,
  format = 'mp4',
  resolution = '1080p',
  aspectRatio = '9:16'
}) => {
  const inputPath = resolveLocalPath(video.videoUrl);
  if (!inputPath) throw new Error('Source video file not found on disk.');

  const { width, height, label } = getDimensionsForRatio(aspectRatio, resolution);
  const isWebm = format === 'webm';
  const ext = isWebm ? 'webm' : 'mp4';
  const outName = `export_${video._id}_${Date.now()}.${ext}`;
  const outPath = path.join(VIDEOS_DIR, outName);

  const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},format=yuv420p`;

  if (isWebm) {
    await runFFmpegArgs([
      '-y',
      '-i', inputPath,
      '-vf', vf,
      '-c:v', 'libvpx-vp9',
      '-deadline', 'realtime',
      '-cpu-used', '4',
      '-c:a', 'libopus',
      outPath
    ]);
  } else {
    await runFFmpegArgs([
      '-y',
      '-i', inputPath,
      '-vf', vf,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      outPath
    ]);
  }

  const thumbUrl = await extractThumbnailAt(outPath, 1, `export_${video._id}`);
  return {
    videoUrl: `/uploads/videos/${outName}`,
    thumbnailUrl: thumbUrl || video.thumbnailUrl,
    resolution: label,
    aspectRatio
  };
};

module.exports = {
  resolveLocalPath,
  extractThumbnailAt,
  trimVideo,
  cropVideo,
  addTextOverlay,
  addSubtitles,
  mixOrReplaceAudio,
  mergeVideos,
  exportVideoFile
};
