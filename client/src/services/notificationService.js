import api from './api';

const notificationService = {
  getNotifications: (limit = 12) => api.get('/notifications', { params: { limit } }),
  markAllRead: () => api.post('/notifications/read-all'),
  markOneRead: (id) => api.post(`/notifications/${encodeURIComponent(id)}/read`)
};

export default notificationService;
