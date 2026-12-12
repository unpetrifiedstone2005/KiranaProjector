import api from './client.js';

// Drop empty filters so the URL stays clean (?category=&search= would fail validation)
const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));

export const productsApi = {
  list: (filters = {}) => api.get('/products', { params: clean(filters) }),
  get: (id) => api.get(`/products/${id}`),
  create: (payload) => api.post('/products', payload),
  update: (id, payload) => api.patch(`/products/${id}`, payload),
  remove: (id) => api.delete(`/products/${id}`),
  // Without a quantity the server uses the engine's recommended quantity
  restock: (id, quantity) => api.post(`/products/${id}/restock`, quantity ? { quantity } : {}),
};
