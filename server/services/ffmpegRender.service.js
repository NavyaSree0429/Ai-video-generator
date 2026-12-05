const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { ffmpeg, ffmpegPath } = require('../utils/ffmpegHelper');
const { synthesizeVoiceover, cleanupTempTTS } = require('./tts.service');
const { generateSceneBreakdown } = require('./aiContent.service');
const { resolveSceneVisual } = require('./visualAsset.service');

const UPLOADS_ROOT = path.join(__dirname, '..', 'uploads');
const VIDEOS_DIR = path.join(UPLOADS_ROOT, 'videos');
const THUMBNAILS_DIR = path.join(UPLOADS_ROOT, 'thumbnails');
const TEMP_DIR = path.join(UPLOADS_ROOT, 'temp');

[VIDEOS_DIR, THUMBNAILS_DIR, TEMP_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const getDimensions = (aspectRatio = '9:16') => {
  if (aspectRatio === '16:9') return { width: 1280, height: 720, label: '1280x720' };
  if (aspectRatio === '1:1') return { width: 720, height: 720, label: '720x720' };
  return { width: 720, height: 1280, label: '720x1280' };
};

const getFontPath = () => {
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

const wrapCaptionText = (text = '', maxChars = 34) => {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars && current) {
      lines.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
    if (lines.length >= 3) break;
  }
  if (current && lines.length < 3) lines.push(current.trim());
  return lines.join('\n');
};

const getMediaDurationSeconds = (filePath) => {
  return new Promise((resolve) => {
    if (!filePath || !ffmpegPath || !fs.existsSync(filePath)) return resolve(0);
    execFile(ffmpegPath, ['-i', filePath], (err, stdout, stderr) => {
      const output = `${stdout || ''}\n${stderr || ''}`;
      const match = output.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (!match) return resolve(0);
      const hrs = parseInt(match[1], 10);
      const mins = parseInt(match[2], 10);
      const secs = parseFloat(match[3]);
      resolve(hrs * 3600 + mins * 60 + secs);
    });
  });
};

const buildMotionFilter = ({ width, height, totalFrames, fps, motion = 'zoom_in', captionFile = null }) => {
  const upW = width * 2;
  const upH = height * 2;
  const baseScale = `scale=${upW}:${upH}:force_original_aspect_ratio=increase,crop=${upW}:${upH}`;
  const N = Math.max(totalFrames - 1, 24);

  let zoomExpr = '';
  switch (motion) {
    case 'zoom_out':
      zoomExpr = `zoompan=z='max(1.35-0.35*on/${N},1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`;
      break;
    case 'pan_right':
      zoomExpr = `zoompan=z='1.32':x='(iw-iw/zoom)*on/${N}':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`;
      break;
    case 'pan_left':
      zoomExpr = `zoompan=z='1.32':x='(iw-iw/zoom)*(1-on/${N})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`;
      break;
    case 'tilt_up':
      zoomExpr = `zoompan=z='1.32':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-on/${N})':d=${totalFrames}:s=${width}x${height}:fps=${fps}`;
      break;
    case 'zoom_in':
    default:
      zoomExpr = `zoompan=z='min(1.0+0.35*on/${N},1.35)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps}`;
      break;
  }

  let chain = `${baseScale},${zoomExpr},vignette=PI/5`;

  const fontEscaped = getFontPath();
  if (captionFile && fs.existsSync(captionFile) && fontEscaped) {
    const safeCaptionPath = captionFile.replace(/\\/g, '/').replace(/:/g, '\\:');
    const fontSize = width >= 1000 ? 32 : 26;
    chain += `,drawtext=fontfile='${fontEscaped}':textfile='${safeCaptionPath}':fontcolor=white:fontsize=${fontSize}:line_spacing=6:box=1:boxcolor=black@0.55:boxborderw=14:x=(w-text_w)/2:y=h-text_h-72`;
  }

  return `${chain},format=yuv420p`;
};

const renderSingleSceneClip = (
  imagePath,
  outputClipPath,
  { width, height, durationSeconds, motion = 'zoom_in', audioPath = null, captionFile = null }
) => {
  const safeDuration = Math.min(Math.max(Number(durationSeconds) || 5, 3.5), 20);
  const fps = 24;
  const totalFrames = Math.ceil(safeDuration * fps);
  const vfFilter = buildMotionFilter({ width, height, totalFrames, fps, motion, captionFile });

  return new Promise((resolve, reject) => {
    // Pass single image WITHOUT -loop 1 so zoompan interpolates smoothly across all frames 0..totalFrames-1
    const command = ffmpeg().input(imagePath);

    if (audioPath && fs.existsSync(audioPath)) {
      command.input(audioPath);
    } else {
      command.input('anullsrc=channel_layout=stereo:sample_rate=44100').inputFormat('lavfi');
    }

    const outputOpts = [
      '-map 0:v:0',
      '-map 1:a:0',
      `-t ${safeDuration}`,
      `-vf ${vfFilter}`,
      '-c:v libx264',
      '-preset ultrafast',
      '-pix_fmt yuv420p',
      '-c:a aac',
      '-b:a 128k',
      '-ar 44100',
      '-ac 2',
      '-movflags +faststart'
    ];

    if (audioPath && fs.existsSync(audioPath)) {
      outputOpts.push('-af apad');
    }

    command
      .outputOptions(outputOpts)
      .output(outputClipPath)
      .on('end', () => resolve({ path: outputClipPath, duration: safeDuration }))
      .on('error', (err) => reject(err))
      .run();
  });
};

const stitchScenesWithTransitions = (sceneClips, transitions, outputMp4Path) => {
  return new Promise((resolve, reject) => {
    if (sceneClips.length === 0) {
      return reject(new Error('No scene clips to stitch.'));
    }

    if (sceneClips.length === 1) {
      fs.copyFileSync(sceneClips[0].path, outputMp4Path);
      return resolve(outputMp4Path);
    }

    const fadeDuration = 0.5;
    const args = ['-y'];
    sceneClips.forEach((clip) => {
      args.push('-i', clip.path);
    });

    const filterParts = [];
    let runningDuration = sceneClips[0].duration;
    let prevVideoLabel = '[0:v]';
    let prevAudioLabel = '[0:a]';

    for (let i = 1; i < sceneClips.length; i += 1) {
      const outV = i === sceneClips.length - 1 ? '[vout]' : `[v${i}]`;
      const outA = i === sceneClips.length - 1 ? '[aout]' : `[a${i}]`;
      const transition = transitions[i - 1] || 'fade';
      const offset = Math.max(0.2, +(runningDuration - fadeDuration).toFixed(3));

      filterParts.push(
        `${prevVideoLabel}[${i}:v]xfade=transition=${transition}:duration=${fadeDuration}:offset=${offset}${outV}`
      );
      filterParts.push(
        `${prevAudioLabel}[${i}:a]acrossfade=d=${fadeDuration}${outA}`
      );

      runningDuration = +(runningDuration + sceneClips[i].duration - fadeDuration).toFixed(3);
      prevVideoLabel = outV;
      prevAudioLabel = outA;
    }

    args.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '[vout]',
      '-map', '[aout]',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      outputMp4Path
    );

    execFile(ffmpegPath, args, { maxBuffer: 1024 * 1024 * 10 }, (err) => {
      if (err) return reject(err);
      resolve(outputMp4Path);
    });
  });
};

const extractThumbnail = (videoPath, thumbnailPath) => {
  return new Promise((resolve) => {
    ffmpeg(videoPath)
      .screenshots({
        timestamps: ['00:00:01'],
        filename: path.basename(thumbnailPath),
        folder: path.dirname(thumbnailPath)
      })
      .on('end', () => resolve(true))
      .on('error', () => resolve(false));
  });
};

const renderVideoAsset = async ({
  jobId,
  prompt,
  jobType = 'text-to-video',
  language = 'English',
  aspectRatio = '9:16',
  duration = 30,
  voiceoverEnabled = true,
  captionsEnabled = true,
  sourceImagePath = null,
  onProgress = null
}) => {
  const { width, height, label } = getDimensions(aspectRatio);
  const videoFilename = `video_${jobId}.mp4`;
  const thumbFilename = `thumb_${jobId}.jpg`;
  const outputMp4Path = path.join(VIDEOS_DIR, videoFilename);
  const outputThumbPath = path.join(THUMBNAILS_DIR, thumbFilename);
  const jobWorkDir = path.join(TEMP_DIR, `render_${jobId}`);
  fs.mkdirSync(jobWorkDir, { recursive: true });

  const cleanupDirs = [jobWorkDir];
  const report = async (pct, msg) => {
    if (typeof onProgress === 'function') {
      await onProgress(pct, msg);
    }
  };

  try {
    await report(25, 'Storyboarding multi-scene animation sequence...');

    const isImageMode = jobType === 'image-to-video' && sourceImagePath && fs.existsSync(sourceImagePath);
    const storyboard = await generateSceneBreakdown({
      prompt,
      imagePath: isImageMode ? sourceImagePath : null,
      language,
      duration,
      jobType
    });

    const scenes = storyboard.scenes;
    const renderedClips = [];
    const sceneMetadata = [];
    const transitions = [];
    const narrationParts = [];
    let heroImagePath = isImageMode ? sourceImagePath : null;

    for (let i = 0; i < scenes.length; i += 1) {
      const scene = scenes[i];
      const progressPct = Math.min(30 + Math.round(((i + 1) / scenes.length) * 50), 82);
      await report(progressPct, `Rendering Scene ${i + 1}/${scenes.length} (${scene.motion.replace('_', ' ')})...`);

      // 1. Resolve visual frame for this specific scene
      let sceneImgPath = path.join(jobWorkDir, `scene_${i}.jpg`);
      if (isImageMode) {
        sceneImgPath = sourceImagePath;
      } else {
        const visual = await resolveSceneVisual({
          prompt: scene.visualPrompt,
          width,
          height,
          destPath: sceneImgPath,
          sceneIndex: i,
          heroImagePath
        });
        sceneImgPath = visual.path;
        if (!heroImagePath && ['Pollinations.ai', 'Hugging Face', 'Wikimedia Commons'].includes(visual.source)) {
          heroImagePath = sceneImgPath;
        }
      }

      // 2. Synthesize per-scene voiceover narration
      let sceneAudioPath = null;
      let audioDur = 0;
      if (voiceoverEnabled && scene.narration) {
        narrationParts.push(scene.narration);
        const ttsResult = await synthesizeVoiceover({
          jobId: `${jobId}_s${i}`,
          text: scene.narration,
          language
        });
        if (ttsResult.cleanupDir) cleanupDirs.push(ttsResult.cleanupDir);
        if (ttsResult.audioPath && fs.existsSync(ttsResult.audioPath)) {
          sceneAudioPath = ttsResult.audioPath;
          audioDur = await getMediaDurationSeconds(sceneAudioPath);
        }
      }

      // 3. Optional burned-in subtitle file
      let captionFile = null;
      if (captionsEnabled && scene.narration) {
        captionFile = path.join(jobWorkDir, `cap_${i}.txt`);
        fs.writeFileSync(captionFile, wrapCaptionText(scene.narration, width >= 1000 ? 48 : 34), 'utf8');
      }

      const targetPerScene = Math.max(4, Math.min(8, Math.round((Number(duration) || 15) / scenes.length)));
      const sceneDuration = Math.min(Math.max(targetPerScene, Math.ceil(audioDur) + 0.8), 16);

      // 4. Render animated clip for this scene
      const sceneClipPath = path.join(jobWorkDir, `clip_${i}.mp4`);
      const clipResult = await renderSingleSceneClip(sceneImgPath, sceneClipPath, {
        width,
        height,
        durationSeconds: sceneDuration,
        motion: scene.motion,
        audioPath: sceneAudioPath,
        captionFile
      });

      renderedClips.push(clipResult);
      if (i > 0) {
        transitions.push(scene.transition || 'fade');
      }

      sceneMetadata.push({
        sceneNumber: scene.sceneNumber,
        prompt: scene.visualPrompt,
        narration: scene.narration,
        motionType: scene.motion,
        duration: sceneDuration,
        clipUrl: `/uploads/videos/${videoFilename}`
      });
    }

    await report(88, `Stitching ${scenes.length} animated scenes with transitions...`);
    await stitchScenesWithTransitions(renderedClips, transitions, outputMp4Path);

    const thumbOk = await extractThumbnail(outputMp4Path, outputThumbPath);
    const totalDuration = await getMediaDurationSeconds(outputMp4Path);

    return {
      videoUrl: `/uploads/videos/${videoFilename}`,
      thumbnailUrl: thumbOk ? `/uploads/thumbnails/${thumbFilename}` : '',
      resolution: label,
      actualDuration: Math.round(totalDuration) || duration,
      audioIncluded: narrationParts.length > 0,
      narrationText: narrationParts.join(' '),
      scenes: sceneMetadata
    };
  } finally {
    cleanupDirs.forEach((dir) => cleanupTempTTS(dir));
  }
};

module.exports = {
  renderVideoAsset,
  getDimensions
};
