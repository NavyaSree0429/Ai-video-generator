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

  // AI Providers & Content Assistance
  getProvidersStatus: () => api.get('/ai/providers/status'),
  generateScript: (payload) => api.post('/ai/scripts/generate', payload),
  generateCaption: (payload) => api.post('/ai/captions/generate', payload),
  generateHashtags: (payload) => api.post('/ai/hashtags/generate', payload),
  translateText: (payload) => api.post('/ai/translate', payload),
};

export default videoService;
