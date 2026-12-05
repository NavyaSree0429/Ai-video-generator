const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { requestTextGeneration } = require('../integrations/ai/pythonClient');

const callGeminiDirect = async (promptText, imagePath = null) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;
    const parts = [{ text: promptText }];

    if (imagePath && fs.existsSync(imagePath)) {
      const ext = path.extname(imagePath).toLowerCase();
      const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const base64Data = fs.readFileSync(imagePath).toString('base64');
      parts.push({
        inlineData: {
          mimeType,
          data: base64Data
        }
      });
    }

    const response = await axios.post(
      url,
      { contents: [{ parts }] },
      { timeout: 15000 }
    );
    const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? text.trim() : null;
  } catch (err) {
    console.warn('[Gemini Direct] Fallback triggered:', err.message);
    return null;
  }
};

const callPollinationsText = async (promptText) => {
  try {
    const url = `https://text.pollinations.ai/${encodeURIComponent(promptText)}`;
    const response = await axios.get(url, { timeout: 10000 });
    if (typeof response.data === 'string' && response.data.trim().length > 10) {
      return response.data.trim();
    }
    return null;
  } catch (err) {
    console.warn('[Pollinations Text] Fallback triggered:', err.message);
    return null;
  }
};

const cleanPromptSubject = (rawPrompt = '') => {
  return rawPrompt
    .replace(/^(please\s+)?(create|generate|make|render|animate|produce|show)\s+(a|an|the)?\s*(cinematic|short|long|devotional|realistic|hd|4k)?\s*(video|reel|clip|animation|scene)?\s*(showing|of|about|featuring|with|depicting)?\s*/i, '')
    .replace(/\b(4k|8k|ultra\s*hd|hyperrealistic|cinematic\s*lighting|slow\s*motion|camera\s*orbit|push-in|aspect\s*ratio)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[,\s.:-]+|[,\s.:-]+$/g, '')
    .trim();
};

/**
 * Generates spoken narration based on the video's visual frame & scene content,
 * rather than reading raw prompt instructions aloud.
 */
const generateVideoNarration = async ({ prompt = '', imagePath = null, language = 'English', duration = 15 }) => {
  const targetSentences = duration >= 45 ? '3 to 4' : '1 to 2';
  const hasImage = Boolean(imagePath && fs.existsSync(imagePath));

  const instruction = hasImage
    ? `Observe the attached video frame carefully and write ONLY the spoken voiceover narration in ${language} (${targetSentences} natural sentences, max 45 words) describing the story, mood, and visuals shown in this scene. Context hint: "${prompt}". Do NOT mention "this image", "video prompt", camera directions, hashtags, or emojis. Output only the spoken words.`
    : `Write ONLY the spoken voiceover narration in ${language} (${targetSentences} natural storytelling sentences, max 45 words) for a video depicting: "${prompt}". Do NOT repeat instructions like "create a video", camera cues, hashtags, or emojis. Output only the spoken narration.`;

  // 1. Gemini Free Tier (with Vision if frame image exists)
  const geminiNarration = await callGeminiDirect(instruction, imagePath);
  if (geminiNarration) {
    return {
      narration: geminiNarration.replace(/["#*]/g, '').trim(),
      provider: hasImage ? 'Google Gemini Vision' : 'Google Gemini'
    };
  }

  // 2. Pollinations Free Text API (zero-key fallback)
  if (!hasImage || prompt) {
    const polyNarration = await callPollinationsText(instruction);
    if (polyNarration && polyNarration.length < 600) {
      return {
        narration: polyNarration.replace(/["#*]/g, '').trim(),
        provider: 'Pollinations Free LLM'
      };
    }
  }

  // 3. Offline Narrative Fallback (extracts visual subject into natural storytelling)
  const subject = cleanPromptSubject(prompt);
  if (!subject) {
    return {
      narration:
        language === 'Telugu'
          ? 'ప్రశాంతమైన ప్రకృతి దృశ్యం, మనసుకు ఆనందాన్ని కలిగించే అందమైన క్షణాలు.'
          : 'A serene visual moment unfolds, bringing calm and wonder to every frame.',
      provider: 'Narrative Template Fallback'
    };
  }

  if (language === 'Telugu') {
    return {
      narration: `${subject}. ఈ అద్భుతమైన దృశ్యం మనసుకు శాంతిని మరియు ఆనందాన్ని కలిగిస్తుంది.`,
      provider: 'Narrative Template Fallback'
    };
  }

  return {
    narration: `Witness ${subject}, captured in serene motion and warm atmospheric beauty.`,
    provider: 'Narrative Template Fallback'
  };
};

const MOTION_PRESETS = ['zoom_in', 'pan_right', 'zoom_out', 'pan_left', 'tilt_up'];
const TRANSITION_PRESETS = ['fade', 'slideleft', 'wiperight', 'smoothleft'];

/**
 * Splits a video concept into multiple distinct visual scenes with progressive narration
 * and camera motion presets.
 */
const generateSceneBreakdown = async ({
  prompt = '',
  imagePath = null,
  language = 'English',
  duration = 30,
  jobType = 'text-to-video'
}) => {
  const sceneCount =
    jobType === 'long-video' ? 5 : duration >= 60 ? 4 : 3;

  const subject = cleanPromptSubject(prompt) || 'serene nature and cinematic light';
  const hasImage = Boolean(imagePath && fs.existsSync(imagePath));

  const jsonPrompt = hasImage
    ? `Observe the attached image and create a ${sceneCount}-scene animated storyboard in JSON array format. Context: "${prompt}". Each item must have: "visualPrompt" (English visual variation/camera angle for this scene), "narration" (1 short natural spoken sentence in ${language}, no quotes/hashtags), "motion" (one of: zoom_in, pan_right, zoom_out, pan_left, tilt_up). Return ONLY valid JSON array.`
    : `Break this video concept into ${sceneCount} distinct progressive cinematic scenes in JSON array format: "${prompt}". Each scene should show a different visual angle, action, or moment. Each item must have: "visualPrompt" (vivid English image prompt describing that exact scene), "narration" (1 short natural spoken sentence in ${language}, no prompt instructions/hashtags), "motion" (one of: zoom_in, pan_right, zoom_out, pan_left, tilt_up). Return ONLY valid JSON array.`;

  const tryParseScenes = (rawText) => {
    if (!rawText) return null;
    try {
      const match = rawText.match(/\[[\s\S]*\]/);
      if (!match) return null;
      const parsed = JSON.parse(match[0]);
      if (!Array.isArray(parsed) || parsed.length < 2) return null;
      return parsed.slice(0, sceneCount).map((s, idx) => ({
        sceneNumber: idx + 1,
        visualPrompt: String(s.visualPrompt || `${subject}, scene ${idx + 1}`).trim(),
        narration: String(s.narration || '').replace(/["#*]/g, '').trim(),
        motion: MOTION_PRESETS.includes(s.motion)
          ? s.motion
          : MOTION_PRESETS[idx % MOTION_PRESETS.length],
        transition: TRANSITION_PRESETS[idx % TRANSITION_PRESETS.length]
      }));
    } catch {
      return null;
    }
  };

  // 1. Try Gemini Free Tier
  const geminiRaw = await callGeminiDirect(jsonPrompt, imagePath);
  const geminiScenes = tryParseScenes(geminiRaw);
  if (geminiScenes) {
    return { scenes: geminiScenes, provider: hasImage ? 'Google Gemini Vision' : 'Google Gemini' };
  }

  // 2. Try Pollinations Free LLM
  if (!hasImage) {
    const polyRaw = await callPollinationsText(jsonPrompt);
    const polyScenes = tryParseScenes(polyRaw);
    if (polyScenes) {
      return { scenes: polyScenes, provider: 'Pollinations Free LLM' };
    }
  }

  // 3. Smart Deterministic Multi-Scene Fallback (distinct angles + progressive narration)
  const sceneBlueprints = [
    {
      angle: 'wide establishing cinematic landscape view at golden dawn, volumetric mist',
      en: `Our story opens across a breathtaking view of ${subject}.`,
      te: `${subject} యొక్క అద్భుతమైన దృశ్యంతో ఈ కథనం ప్రారంభమవుతుంది.`
    },
    {
      angle: 'medium dynamic close-up with glowing warm light rays and flowing motion',
      en: `As the light deepens, every graceful detail comes alive in serene motion.`,
      te: `మెరిసే కాంతి కిరణాల మధ్య ప్రతి దృశ్యం ప్రాణం పోసుకుంటుంది.`
    },
    {
      angle: 'dramatic low-angle close-up, radiant atmosphere, rich cinematic depth of field',
      en: `Peace and timeless energy fill the air in this unforgettable moment.`,
      te: `ప్రశాంతత మరియు దివ్యమైన అనుభూతి ప్రతి క్షణాన్ని మధురంగా మారుస్తాయి.`
    },
    {
      angle: 'aerial panoramic silhouette against glowing twilight clouds and stars',
      en: `Across the horizon, the journey rises into a tranquil twilight glow.`,
      te: `ఆకాశపు అంచుల్లో వెలుగుల నడుమ ఈ ప్రయాణం కొనసాగుతుంది.`
    },
    {
      angle: 'peaceful concluding frame with soft golden embers and radiant calm',
      en: `A lasting impression of serenity remains long after the final frame.`,
      te: `శాంతి మరియు ఆనందం యొక్క మధుర జ్ఞాపకం ఎప్పటికీ నిలిచిపోతుంది.`
    }
  ];

  const scenes = Array.from({ length: sceneCount }, (_, idx) => {
    const bp = sceneBlueprints[idx % sceneBlueprints.length];
    return {
      sceneNumber: idx + 1,
      visualPrompt: `${subject}, ${bp.angle}`,
      narration: language === 'Telugu' ? bp.te : bp.en,
      motion: MOTION_PRESETS[idx % MOTION_PRESETS.length],
      transition: TRANSITION_PRESETS[idx % TRANSITION_PRESETS.length]
    };
  });

  return { scenes, provider: 'Multi-Scene Storyboard Fallback' };
};

const generateScript = async ({ topic, language = 'English', duration = 30, style = 'cinematic' }) => {
  const py = await requestTextGeneration({
    operation: 'script',
    prompt: topic,
    language,
    additionalContext: { duration, style }
  });

  if (py.reachable && py.data?.success && py.data?.output) {
    return { script: py.data.output, provider: py.data.provider || 'Google Gemini' };
  }

  const geminiPrompt = `Create a vivid ${duration}-second ${style} video prompt and short narration script in ${language} about: ${topic}. Return clean descriptive visual scenes ready for AI video generation.`;
  const direct = await callGeminiDirect(geminiPrompt);
  if (direct) {
    return { script: direct, provider: 'Google Gemini' };
  }

  if (language === 'Telugu') {
    return {
      script: `Create a cinematic ${duration}-second devotional & visual scene about ${topic} with golden morning light, slow camera orbit, mist, and peaceful Telugu narration ("${topic} యొక్క పవిత్ర మరియు ప్రశాంతమైన దృశ్యం").`,
      provider: 'Gemini Free Template Fallback'
    };
  }

  return {
    script: `Create a cinematic ${duration}-second ${style} reel showcasing ${topic}, dramatic golden-hour lighting, smooth camera push-in, crisp atmospheric depth, and uplifting background narration.`,
    provider: 'Gemini Free Template Fallback'
  };
};

const generateCaption = async ({ description, language = 'English' }) => {
  const py = await requestTextGeneration({
    operation: 'caption',
    prompt: description,
    language
  });

  if (py.reachable && py.data?.success && py.data?.output) {
    return { caption: py.data.output, provider: py.data.provider || 'Google Gemini' };
  }

  const direct = await callGeminiDirect(
    `Write a concise, engaging Instagram Reels caption in ${language} for a video about: ${description}`
  );
  if (direct) {
    return { caption: direct, provider: 'Google Gemini' };
  }

  return {
    caption:
      language === 'Telugu'
        ? `${description} ✨ మీ అభిప్రాయాన్ని కామెంట్స్‌లో పంచుకోండి!`
        : `${description} ✨ Save & share this reel!`,
    provider: 'Gemini Free Template Fallback'
  };
};

const generateHashtags = async ({ topic, language = 'English', count = 8 }) => {
  const py = await requestTextGeneration({
    operation: 'hashtag',
    prompt: topic,
    language,
    additionalContext: { count }
  });

  if (py.reachable && py.data?.success && py.data?.output) {
    const tags = py.data.output
      .split(/\s+/)
      .filter((t) => t.startsWith('#'))
      .slice(0, count);
    if (tags.length > 0) {
      return { hashtags: tags, provider: py.data.provider || 'Google Gemini' };
    }
  }

  const cleanTopic = topic
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => `#${w.charAt(0).toUpperCase() + w.slice(1)}`);

  const defaults =
    language === 'Telugu'
      ? ['#TeluguReels', '#TeluguContent', '#AIVideo', '#ReelsIndia', '#TrendingTelugu']
      : ['#AIVideo', '#InstagramReels', '#CreativeStudio', '#ReelsDaily', '#FreeAI'];

  return {
    hashtags: [...new Set([...cleanTopic, ...defaults])].slice(0, count),
    provider: 'Gemini Free Template Fallback'
  };
};

const translateText = async ({ text, sourceLanguage = 'English', targetLanguage = 'Telugu' }) => {
  const py = await requestTextGeneration({
    operation: 'translate',
    prompt: text,
    language: targetLanguage,
    additionalContext: { sourceLanguage, targetLanguage }
  });

  if (py.reachable && py.data?.success && py.data?.output) {
    return { translatedText: py.data.output, provider: py.data.provider || 'Google Gemini' };
  }

  const direct = await callGeminiDirect(
    `Translate from ${sourceLanguage} to ${targetLanguage} only, without extra explanation: ${text}`
  );
  if (direct) {
    return { translatedText: direct, provider: 'Google Gemini' };
  }

  return {
    translatedText: `[${targetLanguage}] ${text}`,
    provider: 'Gemini Free Template Fallback'
  };
};

module.exports = {
  generateScript,
  generateCaption,
  generateHashtags,
  translateText,
  generateVideoNarration,
  generateSceneBreakdown
};
