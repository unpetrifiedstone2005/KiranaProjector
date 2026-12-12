import api from './client.js';

export const authApi = {
  setupStatus: () => api.get('/auth/setup-status'),
  setup: (payload) => api.post('/auth/setup', payload), // creates the first owner
  login: (email, password) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  changePassword: ({ currentPassword, newPassword }) => api.post('/auth/change-password', { currentPassword, newPassword }),
  // Logged-out "forgot password": email a one-time link, then set a new password with its token
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, newPassword) => api.post('/auth/reset-password', { token, newPassword }),
};

export const usersApi = {
  list: () => api.get('/users'),
  create: (payload) => api.post('/users', payload),
  resetPassword: (id, newPassword) => api.post(`/users/${id}/reset-password`, { newPassword }),
  remove: (id) => api.delete(`/users/${id}`),
};
