import api from './api';

const projectService = {
  getProjects: (params = {}) => api.get('/projects', { params }),
  getProjectById: (projectId) => api.get(`/projects/${projectId}`),
  createProject: (payload) => api.post('/projects', payload),
  updateProject: (projectId, payload) => api.patch(`/projects/${projectId}`, payload),
  deleteProject: (projectId) => api.delete(`/projects/${projectId}`),
};

export default projectService;
