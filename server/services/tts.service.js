const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { execFile } = require('child_process');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const TEMP_DIR = path.join(__dirname, '..', 'uploads', 'temp');
if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const VOICES = {
  Telugu: 'te-IN-ShrutiNeural',
  English: 'en-US-AriaNeural'
};

/**
 * Translate English prompt to Telugu script using free public endpoint when Telugu voiceover is requested.
 */
const prepareNarrationText = async (text, language) => {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim().slice(0, 450);
  if (!cleaned) {
    return language === 'Telugu'
      ? 'నమస్కారం, ఏఐ వీడియో స్టూడియోకు స్వాగతం.'
      : 'Welcome to AI Video Studio.';
  }

  if (language === 'Telugu' && /^[\x00-\x7F]+$/.test(cleaned)) {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=te&dt=t&q=${encodeURIComponent(cleaned)}`;
      const res = await axios.get(url, { timeout: 6000 });
      const segments = res.data?.[0];
      if (Array.isArray(segments)) {
        const translated = segments.map((s) => s?.[0] || '').join('').trim();
        if (translated) return translated;
      }
    } catch (err) {
      console.warn('[TTS] Free Telugu translation skipped (offline/unavailable):', err.message);
    }
  }

  return cleaned;
};

/**
 * Tier 1: Microsoft Edge Neural TTS (Free, natural Telugu & English voices)
 */
const synthesizeWithEdgeTTS = async (text, language, jobTempDir) => {
  const voice = VOICES[language] || VOICES.English;
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 15000 });

  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioFilePath } = await tts.toFile(jobTempDir, text);
    if (audioFilePath && fs.existsSync(audioFilePath) && fs.statSync(audioFilePath).size > 500) {
      return audioFilePath;
    }
    return null;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
};

/**
 * Tier 2: Free Google Translate TTS HTTP endpoint
 */
const synthesizeWithGoogleTTS = async (text, language, destMp3Path) => {
  const tl = language === 'Telugu' ? 'te' : 'en';
  const snippet = text.slice(0, 190);
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(snippet)}&tl=${tl}&client=tw-ob`;

  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 8000,
    headers: {
      'User-Agent': 'Mozilla/5.0'
    }
  });

  if (response.status === 200 && response.data && response.data.byteLength > 500) {
    fs.writeFileSync(destMp3Path, Buffer.from(response.data));
    return destMp3Path;
  }
  return null;
};

/**
 * Tier 3: Windows Offline SAPI SpeechSynthesizer (100% offline local fallback)
 */
const synthesizeWithWindowsSAPI = (text, destWavPath) => {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      return resolve(null);
    }

    const safeText = text.replace(/'/g, "''").replace(/[\r\n]+/g, ' ');
    const safePath = destWavPath.replace(/'/g, "''");
    const psScript = [
      'Add-Type -AssemblyName System.Speech;',
      '$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
      `$synth.SetOutputToWaveFile('${safePath}');`,
      `$synth.Speak('${safeText}');`,
      '$synth.Dispose();'
    ].join(' ');

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 15000 },
      (err) => {
        if (!err && fs.existsSync(destWavPath) && fs.statSync(destWavPath).size > 1000) {
          return resolve(destWavPath);
        }
        return resolve(null);
      }
    );
  });
};

/**
 * Synthesize real voiceover audio with automatic free-tier fallback
 */
const synthesizeVoiceover = async ({ jobId, text, language = 'English' }) => {
  const jobTempDir = path.join(TEMP_DIR, `tts_${jobId}`);
  if (!fs.existsSync(jobTempDir)) {
    fs.mkdirSync(jobTempDir, { recursive: true });
  }

  const narrationText = await prepareNarrationText(text, language);

  // 1. Edge-TTS (Primary)
  try {
    const edgeFile = await synthesizeWithEdgeTTS(narrationText, language, jobTempDir);
    if (edgeFile) {
      console.log(`[TTS] Synthesized ${language} voiceover via Edge-TTS.`);
      return { audioPath: edgeFile, provider: 'Edge-TTS', cleanupDir: jobTempDir };
    }
  } catch (err) {
    console.warn('[TTS] Edge-TTS fallback triggered:', err.message);
  }

  // 2. Google Translate TTS (Fallback)
  try {
    const gttsPath = path.join(jobTempDir, 'gtts.mp3');
    const gttsFile = await synthesizeWithGoogleTTS(narrationText, language, gttsPath);
    if (gttsFile) {
      console.log(`[TTS] Synthesized ${language} voiceover via Google TTS fallback.`);
      return { audioPath: gttsFile, provider: 'Google-TTS', cleanupDir: jobTempDir };
    }
  } catch (err) {
    console.warn('[TTS] Google TTS fallback triggered:', err.message);
  }

  // 3. Windows Offline SAPI (Local offline fallback)
  try {
    const sapiText = /^[\x00-\x7F]+$/.test(narrationText)
      ? narrationText
      : (text || 'AI Video Studio generation complete.');
    const wavPath = path.join(jobTempDir, 'sapi.wav');
    const sapiFile = await synthesizeWithWindowsSAPI(sapiText, wavPath);
    if (sapiFile) {
      console.log('[TTS] Synthesized voiceover via Windows Offline SAPI.');
      return { audioPath: sapiFile, provider: 'Windows-SAPI', cleanupDir: jobTempDir };
    }
  } catch (err) {
    console.warn('[TTS] Windows SAPI fallback error:', err.message);
  }

  return { audioPath: null, provider: null, cleanupDir: jobTempDir };
};

const cleanupTempTTS = (cleanupDir) => {
  if (cleanupDir && fs.existsSync(cleanupDir)) {
    try {
      fs.rmSync(cleanupDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
};

module.exports = {
  synthesizeVoiceover,
  cleanupTempTTS
};
