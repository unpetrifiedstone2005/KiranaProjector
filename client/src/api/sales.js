import api from './client.js';

export const salesApi = {
  list: (params = {}) => api.get('/sales', { params }),
  create: (payload) => api.post('/sales', payload),
  // Daily sales sheet: { date, items: [{ productId, quantity }] }, saved all-or-nothing
  createBulk: (payload) => api.post('/sales/bulk', payload),
};
