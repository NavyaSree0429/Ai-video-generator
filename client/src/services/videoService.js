import api from './api';

const videoService = {
  // Media upload
  uploadImage: (file, projectId = '') => {
    const formData = new FormData();
    formData.append('file', file);
    if (projectId) {
      formData.append('projectId', projectId);
    }
    return api.post('/media/images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  uploadAudio: (file, projectId = '') => {
    const formData = new FormData();
    formData.append('file', file);
    if (projectId) {
      formData.append('projectId', projectId);
    }
    return api.post('/media/audio', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  uploadSubtitle: (file, projectId = '') => {
    const formData = new FormData();
    formData.append('file', file);
    if (projectId) {
      formData.append('projectId', projectId);
    }
    return api.post('/media/subtitles', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  deleteMedia: (mediaId) => api.delete(`/media/${mediaId}`),

  // Video Generation
  generateTextToVideo: (payload) => api.post('/videos/generate/text', payload),
  generateImageToVideo: (payload) => api.post('/videos/generate/image', payload),
  generateLongVideo: (payload) => api.post('/videos/generate/long', payload),

  // Generation Jobs
  getGenerationJobs: (params = {}) => api.get('/generation-jobs', { params }),
  getGenerationJobStatus: (jobId) => api.get(`/generation-jobs/${jobId}`),
  cancelGenerationJob: (jobId) => api.post(`/generation-jobs/${jobId}/cancel`),
  retryGenerationJob: (jobId) => api.post(`/generation-jobs/${jobId}/retry`),

  // Videos
  getVideos: (params = {}) => api.get('/videos', { params }),
  getVideoById: (videoId) => api.get(`/videos/${videoId}`),
  updateVideo: (videoId, payload) => api.patch(`/videos/${videoId}`, payload),
  deleteVideo: (videoId) => api.delete(`/videos/${videoId}`),

  // Phase 4: Video Editing & Export
  trimVideo: (videoId, payload) => api.post(`/videos/${videoId}/edit/trim`, payload),
  cropVideo: (videoId, payload) => api.post(`/videos/${videoId}/edit/crop`, payload),
  addTextOverlay: (videoId, payload) => api.post(`/videos/${videoId}/edit/text`, payload),
  addSubtitles: (videoId, payload) => api.post(`/videos/${videoId}/edit/subtitles`, payload),
  editAudio: (videoId, payload) => api.post(`/videos/${videoId}/edit/audio`, payload),
  mergeVideos: (videoId, payload) => api.post(`/videos/${videoId}/edit/merge`, payload),
  resetVideoEdits: (videoId) => api.post(`/videos/${videoId}/edit/reset`),
  extractThumbnail: (videoId, timestamp = 1) =>
    api.post(`/videos/${videoId}/edit/thumbnail`, { timestamp }),
  exportVideo: (videoId, payload) => api.post(`/videos/${videoId}/export`, payload),

  // AI Providers & Content Assistance
  getProvidersStatus: () => api.get('/ai/providers/status'),
  generateScript: (payload) => api.post('/ai/scripts/generate', payload),
  generateCaption: (payload) => api.post('/ai/captions/generate', payload),
  generateHashtags: (payload) => api.post('/ai/hashtags/generate', payload),
  translateText: (payload) => api.post('/ai/translate', payload),
};

export default videoService;
