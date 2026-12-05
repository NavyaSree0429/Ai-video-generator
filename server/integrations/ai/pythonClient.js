const axios = require('axios');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
const AI_SERVICE_SECRET = process.env.AI_SERVICE_SECRET || 'internal_service_secret_key_here';

const client = axios.create({
  baseURL: AI_SERVICE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'x-internal-secret': AI_SERVICE_SECRET
  }
});

const checkPythonHealth = async () => {
  try {
    const res = await client.get('/internal/v1/providers/health', { timeout: 3000 });
    return { reachable: true, data: res.data };
  } catch (err) {
    return { reachable: false, error: err.message };
  }
};

const requestVideoGeneration = async (payload) => {
  try {
    const res = await client.post('/internal/v1/generate/video', payload);
    return { reachable: true, data: res.data };
  } catch (err) {
    return { reachable: false, error: err.message };
  }
};

const requestImageToVideo = async (payload) => {
  try {
    const res = await client.post('/internal/v1/generate/image-to-video', payload);
    return { reachable: true, data: res.data };
  } catch (err) {
    return { reachable: false, error: err.message };
  }
};

const requestTextGeneration = async (payload) => {
  try {
    const res = await client.post('/internal/v1/generate/text', payload);
    return { reachable: true, data: res.data };
  } catch (err) {
    return { reachable: false, error: err.message };
  }
};

module.exports = {
  checkPythonHealth,
  requestVideoGeneration,
  requestImageToVideo,
  requestTextGeneration
};
