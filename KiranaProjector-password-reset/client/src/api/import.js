import api from './client.js';

// The CSV file's text is sent as the raw body, so the server needs no upload library
const asCsv = { headers: { 'Content-Type': 'text/csv' }, timeout: 60000 };

export const importsApi = {
  products: (csvText) => api.post('/import/products', csvText, asCsv),
  sales: (csvText) => api.post('/import/sales', csvText, asCsv),
};
