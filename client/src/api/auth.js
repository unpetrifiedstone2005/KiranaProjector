import api from './client.js';

export const authApi = {
  setupStatus: () => api.get('/auth/setup-status'),
  setup: (payload) => api.post('/auth/setup', payload), // creates the first owner
  login: (email, password) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};

export const usersApi = {
  list: () => api.get('/users'),
  create: (payload) => api.post('/users', payload),
  remove: (id) => api.delete(`/users/${id}`),
};
