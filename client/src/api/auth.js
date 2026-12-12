import api from './client.js';

export const authApi = {
  setupStatus: () => api.get('/auth/setup-status'),
  setup: (payload) => api.post('/auth/setup', payload), // creates the first owner
  login: (email, password) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  changePassword: ({ currentPassword, newPassword }) => api.post('/auth/change-password', { currentPassword, newPassword }),
};

export const usersApi = {
  list: () => api.get('/users'),
  create: (payload) => api.post('/users', payload),
  resetPassword: (id, newPassword) => api.post(`/users/${id}/reset-password`, { newPassword }),
  remove: (id) => api.delete(`/users/${id}`),
};
