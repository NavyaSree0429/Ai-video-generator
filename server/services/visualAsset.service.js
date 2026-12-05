const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { execFile } = require('child_process');
const { ffmpegPath } = require('../utils/ffmpegHelper');

const CACHE_DIR = path.join(__dirname, '..', 'uploads', 'cache');
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

// Track Pollinations 45-second IP cooldown so we don't hit 402 needlessly
let lastPollinationsCallAt = 0;
const POLLINATIONS_COOLDOWN_MS = 46000;

const hashPrompt = (str) => crypto.createHash('md5').update(str).digest('hex').slice(0, 12);

const extractSearchKeywords = (prompt = '') => {
  const stopWords = new Set([
    'create', 'generate', 'make', 'render', 'animate', 'show', 'showing', 'video',
    'cinematic', 'scene', 'scenes', 'shot', 'wide', 'establishing', 'medium', 'dynamic',
    'close', 'closeup', 'view', 'angle', 'with', 'and', 'the', 'for', 'from', 'into',
    'that', 'this', 'golden', 'warm', 'light', 'rays', 'flowing', 'motion', 'dramatic',
    'atmosphere', 'rich', 'depth', 'field', 'aerial', 'panoramic', 'concluding', 'frame',
    'volumetric', 'mist', 'peaceful', 'beautiful', 'serene', 'please', 'reel', 'short'
  ]);

  const words = (prompt || '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 2 && !stopWords.has(w.toLowerCase()));

  return words.slice(0, 4).join(' ') || 'himalayas nature sunrise';
};

/**
 * Tier 1: Hugging Face Free Inference API (when HUGGINGFACE_API_KEY is configured)
 */
const fetchHuggingFaceImage = async (prompt, destPath) => {
  const apiKey = (process.env.HUGGINGFACE_API_KEY || '').trim();
  if (!apiKey) return false;

  try {
    const url = 'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell';
    const response = await axios.post(
      url,
      { inputs: prompt },
      {
        responseType: 'arraybuffer',
        timeout: 25000,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (response.status === 200 && response.data && response.data.byteLength > 2000) {
      fs.writeFileSync(destPath, Buffer.from(response.data));
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[Visual] Hugging Face image fallback:', err.response?.status || err.message);
    return false;
  }
};

/**
 * Tier 2: Pollinations.ai Free Image Generation (with 45s IP cooldown awareness + cache)
 */
const fetchPollinationsImage = async (prompt, width, height, destPath) => {
  const cacheKey = hashPrompt(`${prompt}_${width}x${height}`);
  const cachedFile = path.join(CACHE_DIR, `poly_${cacheKey}.jpg`);
  if (fs.existsSync(cachedFile) && fs.statSync(cachedFile).size > 2000) {
    fs.copyFileSync(cachedFile, destPath);
    return true;
  }

  const now = Date.now();
  if (now - lastPollinationsCallAt < POLLINATIONS_COOLDOWN_MS) {
    return false;
  }

  try {
    lastPollinationsCallAt = now;
    const shortPrompt = prompt.slice(0, 180);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(shortPrompt)}?width=${width}&height=${height}&nologo=true`;
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 22000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });

    if (response.status === 200 && response.data && response.data.byteLength > 2000) {
      const buf = Buffer.from(response.data);
      fs.writeFileSync(cachedFile, buf);
      fs.writeFileSync(destPath, buf);
      return true;
    }
    return false;
  } catch (err) {
    const status = err.response?.status;
    if (status === 402 || status === 429) {
      lastPollinationsCallAt = Date.now();
    }
    console.warn(`[Visual] Pollinations fallback (${status || err.message})`);
    return false;
  }
};

/**
 * Tier 3: Wikimedia Commons Free Photographic Search (no API key, zero 402 limits)
 */
const fetchWikimediaSceneImage = async (prompt, destPath, variantIndex = 0) => {
  try {
    const query = extractSearchKeywords(prompt);
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query
    )}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1280&format=json`;

    const res = await axios.get(apiUrl, {
      timeout: 10000,
      headers: { 'User-Agent': 'AiVideoStudio/1.0 (educational-project)' }
    });

    const pages = Object.values(res.data?.query?.pages || {});
    const validImages = pages
      .map((p) => p.imageinfo?.[0])
      .filter(
        (info) =>
          info &&
          info.mime &&
          (info.mime.includes('jpeg') || info.mime.includes('png')) &&
          (info.thumburl || info.url)
      );

    if (validImages.length === 0) return false;

    const chosen = validImages[variantIndex % validImages.length];
    const imageUrl = chosen.thumburl || chosen.url;

    const imgRes = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 15000,
      headers: { 'User-Agent': 'AiVideoStudio/1.0 (educational-project)' }
    });

    if (imgRes.status === 200 && imgRes.data && imgRes.data.byteLength > 2000) {
      fs.writeFileSync(destPath, Buffer.from(imgRes.data));
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[Visual] Wikimedia fallback:', err.message);
    return false;
  }
};

/**
 * Tier 4A: Create distinct color-graded/cropped camera angle from an already fetched hero image
 */
const createCinematicVariantFromImage = (srcImagePath, destPath, variantIndex = 1) => {
  return new Promise((resolve) => {
    if (!ffmpegPath || !fs.existsSync(srcImagePath)) return resolve(false);

    const filters = [
      'eq=brightness=0.04:contrast=1.12:saturation=1.2',
      'hflip,eq=contrast=1.08:saturation=1.15,hue=h=12',
      'crop=iw*0.82:ih*0.82:iw*0.09:ih*0.05,eq=contrast=1.15:saturation=1.25',
      'crop=iw*0.85:ih*0.85:0:ih*0.1,eq=brightness=-0.03:contrast=1.18:saturation=1.1'
    ];
    const vf = filters[variantIndex % filters.length];

    execFile(
      ffmpegPath,
      ['-y', '-i', srcImagePath, '-vf', vf, '-q:v', '2', destPath],
      (err) => resolve(!err && fs.existsSync(destPath))
    );
  });
};

/**
 * Tier 4B: Offline procedural dynamic pattern (never a flat solid color)
 */
const createOfflineProceduralImage = (destPath, { width, height, sceneIndex = 0 }) => {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error('FFmpeg binary missing'));

    const palettes = [
      'color=c=#1e1b4b',
      'color=c=#3b0764',
      'color=c=#451a03',
      'color=c=#064e3b',
      'color=c=#0f172a'
    ];
    const base = palettes[sceneIndex % palettes.length];
    const hueShift = sceneIndex * 35;

    // Generate rich textured plasma/light gradient instead of flat box
    const vf = `geq=r='clip(128+90*sin((X+${sceneIndex * 110})/95)*cos((Y+${sceneIndex * 70})/110),0,255)':g='clip(80+70*cos((X+Y+${sceneIndex * 90})/130),0,255)':b='clip(160+85*sin((X-Y)/100),0,255)',hue=h=${hueShift},vignette=PI/4`;

    execFile(
      ffmpegPath,
      ['-y', '-f', 'lavfi', '-i', `${base}:s=${width}x${height}`, '-vf', vf, '-frames:v', '1', destPath],
      (err) => {
        if (err) return reject(err);
        resolve(destPath);
      }
    );
  });
};

/**
 * Resolve visual image for a scene using multi-tier zero-cost pipeline
 */
const resolveSceneVisual = async ({
  prompt,
  width,
  height,
  destPath,
  sceneIndex = 0,
  heroImagePath = null
}) => {
  // 1. Hugging Face Free API (if key provided)
  if (await fetchHuggingFaceImage(prompt, destPath)) {
    return { path: destPath, source: 'Hugging Face' };
  }

  // 2. Pollinations.ai Free AI (for Scene 0 or if cooldown elapsed)
  if (await fetchPollinationsImage(prompt, width, height, destPath)) {
    return { path: destPath, source: 'Pollinations.ai' };
  }

  // 3. Wikimedia Commons Free Photo Search (distinct real visual per scene!)
  if (await fetchWikimediaSceneImage(prompt, destPath, sceneIndex)) {
    return { path: destPath, source: 'Wikimedia Commons' };
  }

  // 4. Derive a distinct cinematic angle/grade if we already have a hero image
  if (heroImagePath && fs.existsSync(heroImagePath)) {
    if (await createCinematicVariantFromImage(heroImagePath, destPath, sceneIndex)) {
      return { path: destPath, source: 'Hero Angle Variant' };
    }
  }

  // 5. Offline textured procedural fallback
  await createOfflineProceduralImage(destPath, { width, height, sceneIndex });
  return { path: destPath, source: 'Procedural Visual' };
};

module.exports = {
  resolveSceneVisual,
  extractSearchKeywords
};
