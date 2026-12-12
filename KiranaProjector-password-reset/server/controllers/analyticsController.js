import Product from '../models/Product.js';
import ApiError from '../utils/ApiError.js';
import {
  FORECAST_CONFIG,
  getDashboardSummary,
  getProductForecastChart,
  getReorderRecommendations,
} from '../services/forecastService.js';

/** GET /api/analytics/summary?festival=  (KPI cards) */
export async function getSummary(req, res) {
  const data = await getDashboardSummary({ festivalMode: req.validated.query.festival });
  res.json({ success: true, data });
}

/** GET /api/analytics/reorders?festival=  (reorder table, most urgent first) */
export async function getReorders(req, res) {
  const data = await getReorderRecommendations({ festivalMode: req.validated.query.festival });
  res.json({ success: true, data, meta: { count: data.length } });
}

/** GET /api/analytics/forecast/:id?festival=  (chart: 14 days actual + 7 days forecast) */
export async function getForecast(req, res) {
  const product = await Product.findById(req.validated.params.id);
  if (!product) throw ApiError.notFound(`Product ${req.validated.params.id} not found`);
  const data = await getProductForecastChart(product, { festivalMode: req.validated.query.festival });
  res.json({ success: true, data });
}

/** GET /api/analytics/config: exposes the model's parameters so the UI can explain them */
export function getConfig(_req, res) {
  res.json({ success: true, data: FORECAST_CONFIG });
}
