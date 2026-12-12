import ApiError from '../utils/ApiError.js';
import { importProductsCsv, importSalesCsv } from '../services/importService.js';

// The CSV is sent as the raw request body (Content-Type: text/csv), not as a
// multipart upload, so no file-upload library is needed.
function csvBody(req) {
  if (typeof req.body !== 'string' || !req.body.trim()) {
    throw ApiError.badRequest('Send the CSV file contents as the request body with Content-Type: text/csv');
  }
  return req.body;
}

/** POST /api/import/products  (text/csv) */
export async function importProducts(req, res) {
  const data = await importProductsCsv(csvBody(req));
  res.json({ success: true, data });
}

/** POST /api/import/sales  (text/csv) */
export async function importSales(req, res) {
  const data = await importSalesCsv(csvBody(req));
  res.json({ success: true, data });
}
