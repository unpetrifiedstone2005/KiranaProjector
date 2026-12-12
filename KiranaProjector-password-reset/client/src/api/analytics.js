import api from './client.js';

const opts = (festival) => ({ params: festival ? { festival: true } : {} });

export const analyticsApi = {
  summary: (festival) => api.get('/analytics/summary', opts(festival)),
  reorders: (festival) => api.get('/analytics/reorders', opts(festival)),
  forecast: (productId, festival) => api.get(`/analytics/forecast/${productId}`, opts(festival)),
};
