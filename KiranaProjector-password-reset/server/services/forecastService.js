/**
 * KiranaIQ Forecast & Reorder Engine
 * ==================================
 * A small, explainable statistical model in plain Node.js. Every number it returns
 * can be traced back to a formula below, which matters more for a shop owner (and a
 * reviewer) than a black-box model that is slightly more accurate.
 *
 * PIPELINE for one SKU
 * --------------------
 *  1. Daily series   : units sold per day for the last 30 complete days (zero-filled).
 *  2. WMA (level)    : weighted moving average; the last 7 days count RECENT_WEIGHT× more.
 *  3. Weekly shape   : weekend/weekday ratio k learned from the SKU's own history,
 *                      turned into day indices that average to 1 across a week.
 *  4. Event boost    : optional festival mode (bigger boost for isSeasonal SKUs).
 *  5. 7-day forecast : forecast(day) = WMA × dayIndex(day) × eventBoost
 *  6. Inventory math : avg demand d̄, demand std-dev σ, lead time L (days)
 *        Days of stock (DOS)  = currentStock / d̄
 *        Safety stock (SS)    = Z × σ × √L          (Z = 1.65 → ~95% service level)
 *        Reorder point (ROP)  = d̄ × L + SS
 *        Order-up-to level    = d̄ × (L + REVIEW_PERIOD_DAYS) + SS
 *        Recommended qty      = ceil(order-up-to − currentStock), only when stock ≤ ROP + buffer
 *  7. Classification : CRITICAL_STOCKOUT → REORDER_SOON → OVERSTOCKED → HEALTHY
 *
 * The pure functions (no DB access) are exported for unit tests. The DB-backed
 * functions at the bottom fetch sales with one aggregation, avoiding N+1 queries.
 */
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import { STOCK_STATUS } from '../config/constants.js';
import { addDays, daysBetween, isWeekend, toISODate, toUTCDateOnly, todayInStoreTZ } from '../utils/dates.js';

export const FORECAST_CONFIG = Object.freeze({
  HISTORY_DAYS: 30, // look-back window for the WMA and σ
  RECENT_DAYS: 7, // the "recent" part of the window...
  RECENT_WEIGHT: 2, // ...counts this many times more than older days
  HORIZON_DAYS: 7, // forecast length
  CHART_HISTORY_DAYS: 14, // actual sales shown on the chart
  MIN_HISTORY_DAYS: 7, // below this, the forecast is flagged as low-confidence
  SERVICE_LEVEL_Z: 1.65, // z-score for a 95% one-sided service level
  REVIEW_PERIOD_DAYS: 7, // an order should cover lead time + one week of selling
  REORDER_SOON_BUFFER_DAYS: 2, // warn this many days of demand *before* hitting ROP
  OVERSTOCK_DAYS: 45, // more than ~1.5 months of cover = cash stuck on the shelf
  WEEKEND_RATIO_MIN: 0.7, // clamp the learned weekend ratio to sane bounds
  WEEKEND_RATIO_MAX: 2.5,
  FESTIVAL_BOOST_GENERAL: 1.15, // festival footfall lifts everything a little...
  FESTIVAL_BOOST_SEASONAL: 1.5, // ...and seasonal SKUs a lot
});

const STATUS_RANK = {
  [STOCK_STATUS.CRITICAL_STOCKOUT]: 0,
  [STOCK_STATUS.REORDER_SOON]: 1,
  [STOCK_STATUS.OVERSTOCKED]: 2,
  [STOCK_STATUS.HEALTHY]: 3,
};

const round = (n, dp = 1) => Number(n.toFixed(dp));

/* ------------------------------------------------------------------ */
/* Pure building blocks                                                */
/* ------------------------------------------------------------------ */

/**
 * Weighted moving average over a daily series (oldest → newest).
 * The newest `recentDays` points get weight `recentWeight`, the rest weight 1:
 *      WMA = Σ(wᵢ·qᵢ) / Σwᵢ
 * With 30 days, a 7-day window and weight 2, the last week drives ~38% of the result
 * instead of ~23%, so the forecast reacts to recent change without overreacting to one day.
 */
export function weightedMovingAverage(series, recentDays = FORECAST_CONFIG.RECENT_DAYS, recentWeight = FORECAST_CONFIG.RECENT_WEIGHT) {
  if (!series.length) return 0;
  let weightedSum = 0;
  let weightTotal = 0;
  series.forEach((qty, i) => {
    const isRecent = i >= series.length - recentDays;
    const w = isRecent ? recentWeight : 1;
    weightedSum += w * qty;
    weightTotal += w;
  });
  return weightedSum / weightTotal;
}

/** Population standard deviation: how much daily sales swing around their mean. */
export function standardDeviation(series) {
  if (series.length < 2) return 0;
  const mean = series.reduce((a, b) => a + b, 0) / series.length;
  const variance = series.reduce((sum, x) => sum + (x - mean) ** 2, 0) / series.length;
  return Math.sqrt(variance);
}

/**
 * Weekend ratio k = (avg weekend-day sales) / (avg weekday sales), learned per SKU.
 * Snacks may come out at 1.5, atta near 1.2. Falls back to 1 (no weekly pattern)
 * when there isn't enough data, and is clamped so one freak Sunday can't distort it.
 */
export function weekendRatio(series, dates) {
  const weekend = [];
  const weekday = [];
  series.forEach((qty, i) => (isWeekend(dates[i]) ? weekend : weekday).push(qty));

  if (weekend.length < 2 || weekday.length < 3) return 1;
  const avgWeekday = weekday.reduce((a, b) => a + b, 0) / weekday.length;
  const avgWeekend = weekend.reduce((a, b) => a + b, 0) / weekend.length;
  if (avgWeekday === 0) return 1;

  const k = avgWeekend / avgWeekday;
  return Math.min(FORECAST_CONFIG.WEEKEND_RATIO_MAX, Math.max(FORECAST_CONFIG.WEEKEND_RATIO_MIN, k));
}

/**
 * Turns k into day indices that average to exactly 1 over a 7-day week:
 *      5·weekday + 2·weekend = 7   and   weekend = k·weekday
 *   →  weekday = 7 / (5 + 2k),   weekend = 7k / (5 + 2k)
 * So the WMA (an all-days average) is redistributed across the week, not inflated:
 * the weekly total forecast still equals 7 × WMA.
 */
export function dayIndices(k) {
  const weekday = 7 / (5 + 2 * k);
  return { weekday, weekend: k * weekday };
}

/** Festival multiplier: seasonal SKUs get the big boost, everything else a small one. */
export function eventMultiplier(isSeasonal, { festivalMode = false } = {}) {
  if (!festivalMode) return 1;
  return isSeasonal ? FORECAST_CONFIG.FESTIVAL_BOOST_SEASONAL : FORECAST_CONFIG.FESTIVAL_BOOST_GENERAL;
}

/**
 * Status rules, checked in order of urgency:
 *  - CRITICAL_STOCKOUT: stock lasts less than the supplier lead time (DOS < L), so even
 *    ordering right now cannot prevent a stockout. Also any zero stock with live demand.
 *  - REORDER_SOON: stock is at or near the reorder point (within a small buffer).
 *  - OVERSTOCKED: more than OVERSTOCK_DAYS of cover, or stock with no demand at all.
 *  - HEALTHY: everything else.
 */
export function classifyStock({ currentStock, avgDailyDemand, daysOfStock, reorderPoint, leadTimeDays, hasEnoughHistory }) {
  const { REORDER_SOON_BUFFER_DAYS, OVERSTOCK_DAYS } = FORECAST_CONFIG;

  if (avgDailyDemand > 0) {
    if (currentStock === 0 || daysOfStock < leadTimeDays) return STOCK_STATUS.CRITICAL_STOCKOUT;
    if (currentStock <= reorderPoint + avgDailyDemand * REORDER_SOON_BUFFER_DAYS) return STOCK_STATUS.REORDER_SOON;
  }
  // Never call a new SKU "overstocked" just because it has no sales history yet
  if (hasEnoughHistory && currentStock > 0 && (avgDailyDemand === 0 || daysOfStock > OVERSTOCK_DAYS)) {
    return STOCK_STATUS.OVERSTOCKED;
  }
  return STOCK_STATUS.HEALTHY;
}

/**
 * Core engine for one SKU. Pure: same input → same output.
 *
 * @param {object} product        product fields (currentStock, leadTimeDays, isSeasonal, costPrice, ...)
 * @param {number[]} series       daily units sold, oldest → newest, last element = historyEnd
 * @param {Date} historyEnd       date of the last element (normally yesterday)
 * @param {object} options        { festivalMode }
 */
export function computeForecast(product, series, historyEnd, options = {}) {
  const cfg = FORECAST_CONFIG;
  const dates = series.map((_, i) => addDays(historyEnd, i - (series.length - 1)));
  const observedDays = series.length;
  const hasEnoughHistory = observedDays >= cfg.MIN_HISTORY_DAYS;

  // Steps 2-4: level, weekly shape, event boost
  const wma = weightedMovingAverage(series);
  const k = weekendRatio(series, dates);
  const idx = dayIndices(k);
  const boost = eventMultiplier(product.isSeasonal, options);

  // Step 5: day-by-day forecast, starting the day after historyEnd (i.e. today)
  const dailyForecast = Array.from({ length: cfg.HORIZON_DAYS }, (_, i) => {
    const date = addDays(historyEnd, i + 1);
    const qty = wma * (isWeekend(date) ? idx.weekend : idx.weekday) * boost;
    return { date: toISODate(date), forecast: round(qty) };
  });

  // Step 6: inventory math, using the forecast's mean as expected daily demand d̄
  const avgDailyDemand = dailyForecast.reduce((s, d) => s + d.forecast, 0) / cfg.HORIZON_DAYS;
  const sigma = standardDeviation(series) * boost;
  const L = product.leadTimeDays;
  const safetyStock = cfg.SERVICE_LEVEL_Z * sigma * Math.sqrt(L);
  const reorderPoint = avgDailyDemand * L + safetyStock;
  const orderUpToLevel = avgDailyDemand * (L + cfg.REVIEW_PERIOD_DAYS) + safetyStock;
  const daysOfStock = avgDailyDemand > 0 ? product.currentStock / avgDailyDemand : null; // null = infinite

  const status = classifyStock({
    currentStock: product.currentStock,
    avgDailyDemand,
    daysOfStock: daysOfStock ?? Infinity,
    reorderPoint,
    leadTimeDays: L,
    hasEnoughHistory,
  });

  const needsReorder = status === STOCK_STATUS.CRITICAL_STOCKOUT || status === STOCK_STATUS.REORDER_SOON;
  const recommendedQty = needsReorder ? Math.max(0, Math.ceil(orderUpToLevel - product.currentStock)) : 0;

  return {
    status,
    avgDailyDemand: round(avgDailyDemand, 2),
    weightedMovingAverage: round(wma, 2),
    weekendRatio: round(k, 2),
    eventMultiplier: boost,
    demandStdDev: round(sigma, 2),
    daysOfStock: daysOfStock === null ? null : round(daysOfStock),
    safetyStock: Math.ceil(safetyStock),
    reorderPoint: Math.ceil(reorderPoint),
    recommendedQty,
    reorderCost: round(recommendedQty * (product.costPrice ?? 0), 2),
    forecast7DayTotal: Math.round(avgDailyDemand * cfg.HORIZON_DAYS),
    dailyForecast,
    observedDays,
    lowConfidence: !hasEnoughHistory,
  };
}

/** Sort key for the reorder table: worst status first, then fewest days of stock. */
export function byUrgency(a, b) {
  const rankDiff = STATUS_RANK[a.forecast.status] - STATUS_RANK[b.forecast.status];
  if (rankDiff !== 0) return rankDiff;
  return (a.forecast.daysOfStock ?? Infinity) - (b.forecast.daysOfStock ?? Infinity);
}

/* ------------------------------------------------------------------ */
/* DB-backed helpers                                                   */
/* ------------------------------------------------------------------ */

/**
 * The window of complete days to learn from: [today − HISTORY_DAYS, yesterday].
 * Today is excluded because a half-finished day would drag the average down.
 */
export function historyWindow(today = todayInStoreTZ(), days = FORECAST_CONFIG.HISTORY_DAYS) {
  const end = addDays(today, -1);
  const start = addDays(today, -days);
  return { start, end };
}

/**
 * One aggregation for all requested products: total units per (product, day).
 * Returns Map<productId, Map<'YYYY-MM-DD', qty>>.
 */
async function fetchDailySales(productIds, start, end) {
  const rows = await Sale.aggregate([
    { $match: { product: { $in: productIds }, date: { $gte: start, $lte: end } } },
    { $group: { _id: { product: '$product', date: '$date' }, qty: { $sum: '$quantity' } } },
  ]);

  const byProduct = new Map();
  for (const { _id, qty } of rows) {
    const key = _id.product.toString();
    if (!byProduct.has(key)) byProduct.set(key, new Map());
    byProduct.get(key).set(toISODate(_id.date), qty);
  }
  return byProduct;
}

/**
 * Builds a zero-filled series from `start` to `end`. Days before the product
 * existed are dropped, so a SKU added last week isn't diluted by 23 fake zero days.
 */
function buildSeries(dayMap, product, start, end) {
  const createdDay = product.createdAt ? toUTCDateOnly(product.createdAt) : start;
  const from = createdDay > start ? createdDay : start;
  const length = Math.max(0, daysBetween(from, end) + 1);
  return Array.from({ length }, (_, i) => dayMap?.get(toISODate(addDays(from, i))) ?? 0);
}

/** Attaches a `forecast` object to each product (accepts docs or lean objects). */
export async function forecastProducts(products, options = {}) {
  if (!products.length) return [];
  const { start, end } = historyWindow();
  const ids = products.map((p) => new mongoose.Types.ObjectId(String(p._id)));
  const salesMap = await fetchDailySales(ids, start, end);

  return products.map((p) => {
    const plain = typeof p.toJSON === 'function' ? p.toJSON() : p;
    const series = buildSeries(salesMap.get(String(p._id)), plain, start, end);
    return { ...plain, forecast: computeForecast(plain, series, end, options) };
  });
}

export async function forecastAllProducts(options = {}) {
  const products = await Product.find().sort({ name: 1 });
  return forecastProducts(products, options);
}

/** Reorder table: only SKUs that need action, most urgent first. */
export async function getReorderRecommendations(options = {}) {
  const all = await forecastAllProducts(options);
  return all
    .filter((p) => p.forecast.recommendedQty > 0)
    .sort(byUrgency)
    .map((p) => ({
      _id: p._id,
      name: p.name,
      skuCode: p.skuCode,
      category: p.category,
      unit: p.unit,
      currentStock: p.currentStock,
      leadTimeDays: p.leadTimeDays,
      ...p.forecast,
      dailyForecast: undefined, // not needed in the table
    }));
}

/** KPI cards. */
export async function getDashboardSummary(options = {}) {
  const all = await forecastAllProducts(options);
  const count = (status) => all.filter((p) => p.forecast.status === status).length;

  return {
    totalSkus: all.length,
    criticalStockouts: count(STOCK_STATUS.CRITICAL_STOCKOUT),
    reorderSoon: count(STOCK_STATUS.REORDER_SOON),
    overstocked: count(STOCK_STATUS.OVERSTOCKED),
    healthy: count(STOCK_STATUS.HEALTHY),
    totalInventoryValue: round(all.reduce((s, p) => s + p.currentStock * p.costPrice, 0), 2), // at cost
    totalRetailValue: round(all.reduce((s, p) => s + p.currentStock * p.sellingPrice, 0), 2),
    pendingReorderCost: round(all.reduce((s, p) => s + p.forecast.reorderCost, 0), 2),
  };
}

/**
 * Chart data for one SKU: last 14 days of actual sales + the next 7 days of forecast.
 * Each point has `actual` or `forecast` (the other is null), so Recharts can draw two
 * lines on one shared date axis. The last actual point also carries `forecast` so the
 * two lines meet instead of leaving a gap.
 */
export async function getProductForecastChart(product, options = {}) {
  const [withForecast] = await forecastProducts([product], options);
  const { end } = historyWindow();
  const chartStart = addDays(end, -(FORECAST_CONFIG.CHART_HISTORY_DAYS - 1));

  const salesMap = await fetchDailySales([new mongoose.Types.ObjectId(String(product._id))], chartStart, end);
  const dayMap = salesMap.get(String(product._id));

  const history = Array.from({ length: FORECAST_CONFIG.CHART_HISTORY_DAYS }, (_, i) => {
    const date = toISODate(addDays(chartStart, i));
    return { date, actual: dayMap?.get(date) ?? 0, forecast: null };
  });
  history[history.length - 1].forecast = history[history.length - 1].actual; // join the lines

  const future = withForecast.forecast.dailyForecast.map((d) => ({ date: d.date, actual: null, forecast: d.forecast }));

  const { dailyForecast, ...metrics } = withForecast.forecast;
  return {
    product: { _id: withForecast._id, name: withForecast.name, skuCode: withForecast.skuCode, unit: withForecast.unit, currentStock: withForecast.currentStock },
    metrics,
    series: [...history, ...future],
  };
}
