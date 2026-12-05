const { getProviders, getProvidersStatus } = require('../services/aiProvider.service');
const {
  generateScript,
  generateCaption,
  generateHashtags,
  translateText
} = require('../services/aiContent.service');
const { successResponse, errorResponse } = require('../utils/apiResponse');

const listProviders = async (req, res) => {
  try {
    const providers = await getProviders();
    return successResponse(res, 200, 'AI providers retrieved', { providers });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error retrieving providers');
  }
};

const providerStatus = async (req, res) => {
  try {
    const status = await getProvidersStatus();
    return successResponse(res, 200, 'AI provider status retrieved', status);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error checking provider status');
  }
};

const createScript = async (req, res) => {
  try {
    const { topic, language = 'English', duration = 30, style = 'cinematic' } = req.body;
    if (!topic || !topic.trim()) {
      return errorResponse(res, 400, 'Topic is required to generate a script.');
    }

    const result = await generateScript({
      topic: topic.trim(),
      language,
      duration,
      style
    });

    return successResponse(res, 200, 'Script generated successfully', result);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error generating script');
  }
};

const createCaption = async (req, res) => {
  try {
    const { description, language = 'English' } = req.body;
    if (!description || !description.trim()) {
      return errorResponse(res, 400, 'Description is required to generate a caption.');
    }

    const result = await generateCaption({
      description: description.trim(),
      language
    });

    return successResponse(res, 200, 'Caption generated successfully', result);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error generating caption');
  }
};

const createHashtags = async (req, res) => {
  try {
    const { topic, language = 'English', count = 8 } = req.body;
    if (!topic || !topic.trim()) {
      return errorResponse(res, 400, 'Topic is required to generate hashtags.');
    }

    const result = await generateHashtags({
      topic: topic.trim(),
      language,
      count
    });

    return successResponse(res, 200, 'Hashtags generated successfully', result);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error generating hashtags');
  }
};

const translateContent = async (req, res) => {
  try {
    const { text, sourceLanguage = 'English', targetLanguage = 'Telugu' } = req.body;
    if (!text || !text.trim()) {
      return errorResponse(res, 400, 'Text is required for translation.');
    }

    const result = await translateText({
      text: text.trim(),
      sourceLanguage,
      targetLanguage
    });

    return successResponse(res, 200, 'Translation completed', result);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error translating content');
  }
};

const createThumbnail = async (req, res) => {
  try {
    const { prompt = 'Cinematic video thumbnail', language = 'English' } = req.body;
    const encoded = encodeURIComponent(prompt);
    const thumbnailUrl = `https://image.pollinations.ai/prompt/${encoded}?width=720&height=1280&nologo=true`;
    return successResponse(res, 200, 'Thumbnail URL generated', {
      thumbnailUrl,
      language,
      provider: 'Pollinations.ai'
    });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error generating thumbnail');
  }
};

module.exports = {
  listProviders,
  providerStatus,
  createScript,
  createCaption,
  createHashtags,
  translateContent,
  createThumbnail
};
