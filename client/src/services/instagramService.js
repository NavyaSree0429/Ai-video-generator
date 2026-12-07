import api from './api';

const instagramService = {
  getConnectUrl: () => api.get('/instagram/connect'),
  getAccount: () => api.get('/instagram/account'),
  disconnectAccount: () => api.delete('/instagram/account'),
  getStatus: () => api.get('/instagram/status'),
  toggleAutomaticPublishing: (enabled, consentConfirmed = false) =>
    api.post('/instagram/automatic-publishing', { enabled, consentConfirmed }),
  publishNow: (payload) => api.post('/instagram/publish', payload),
  schedulePost: (payload) => api.post('/instagram/schedule', payload),
  getPublishingHistory: (params = {}) =>
    api.get('/instagram/publishing-history', { params }),
  getPublishJob: (jobId) => api.get(`/instagram/publish-jobs/${jobId}`),
  cancelPublishJob: (jobId) => api.post(`/instagram/publish-jobs/${jobId}/cancel`),
  retryPublishJob: (jobId) => api.post(`/instagram/publish-jobs/${jobId}/retry`)
};

export default instagramService;
