/**
 * Unit tests for the forecasting maths. These are pure functions, so no database is
 * needed: every expected value below can be worked out by hand from the formulas.
 */
import { describe, expect, it } from 'vitest';
import {
  FORECAST_CONFIG,
  byUrgency,
  classifyStock,
  computeForecast,
  dayIndices,
  eventMultiplier,
  standardDeviation,
  weekendRatio,
  weightedMovingAverage,
} from '../services/forecastService.js';
import { addDays, isWeekend } from '../utils/dates.js';

// Fixed reference date so results never depend on when the tests run.
// 2026-12-10 is a Thursday, so the forecast window is Fri 11 → Thu 17 Dec.
const HISTORY_END = new Date('2026-12-10T00:00:00.000Z');
const datesEndingAt = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));

const product = (overrides = {}) => ({
  currentStock: 100,
  leadTimeDays: 3,
  isSeasonal: false,
  costPrice: 10,
  ...overrides,
});

describe('weightedMovingAverage', () => {
  it('returns 0 for an empty series', () => {
    expect(weightedMovingAverage([])).toBe(0);
  });

  it('equals the plain mean when every day is the same', () => {
    expect(weightedMovingAverage(Array(30).fill(10))).toBe(10);
  });

  it('weights the most recent 7 days twice as much', () => {
    // 23 old days selling 1, last 7 days selling 4:
    // (23×1×1 + 7×4×2) / (23 + 7×2) = 79 / 37
    const series = [...Array(23).fill(1), ...Array(7).fill(4)];
    expect(weightedMovingAverage(series)).toBeCloseTo(79 / 37, 10);
    // The plain mean would be (23 + 28) / 30 = 1.7, so recency pulls the estimate up
    expect(weightedMovingAverage(series)).toBeGreaterThan(51 / 30);
  });
});

describe('standardDeviation', () => {
  it('is 0 for constant demand and for fewer than 2 points', () => {
    expect(standardDeviation([5, 5, 5, 5])).toBe(0);
    expect(standardDeviation([7])).toBe(0);
  });

  it('matches the population standard deviation', () => {
    // mean 5, squared deviations 9,1,1,9 → variance 5
    expect(standardDeviation([2, 4, 6, 8])).toBeCloseTo(Math.sqrt(5), 10);
  });
});

describe('weekendRatio', () => {
  it('learns weekend ÷ weekday from history', () => {
    const dates = datesEndingAt(HISTORY_END, 28);
    const series = dates.map((d) => (isWeekend(d) ? 15 : 10));
    expect(weekendRatio(series, dates)).toBeCloseTo(1.5, 10);
  });

  it('clamps extreme ratios', () => {
    const dates = datesEndingAt(HISTORY_END, 28);
    const series = dates.map((d) => (isWeekend(d) ? 100 : 1));
    expect(weekendRatio(series, dates)).toBe(FORECAST_CONFIG.WEEKEND_RATIO_MAX);
  });

  it('falls back to 1 with too little data or zero weekday sales', () => {
    const short = datesEndingAt(HISTORY_END, 3);
    expect(weekendRatio([5, 5, 5], short)).toBe(1);

    const dates = datesEndingAt(HISTORY_END, 14);
    const weekendOnly = dates.map((d) => (isWeekend(d) ? 5 : 0));
    expect(weekendRatio(weekendOnly, dates)).toBe(1);
  });
});

describe('dayIndices', () => {
  it.each([1, 1.3, 2.5])('average exactly 1 over a week (k = %s)', (k) => {
    const { weekday, weekend } = dayIndices(k);
    expect(5 * weekday + 2 * weekend).toBeCloseTo(7, 10);
    expect(weekend / weekday).toBeCloseTo(k, 10);
  });
});

describe('eventMultiplier', () => {
  it('is 1 when festival mode is off', () => {
    expect(eventMultiplier(true)).toBe(1);
    expect(eventMultiplier(false, { festivalMode: false })).toBe(1);
  });

  it('boosts seasonal SKUs more than the rest', () => {
    expect(eventMultiplier(true, { festivalMode: true })).toBe(FORECAST_CONFIG.FESTIVAL_BOOST_SEASONAL);
    expect(eventMultiplier(false, { festivalMode: true })).toBe(FORECAST_CONFIG.FESTIVAL_BOOST_GENERAL);
  });
});

describe('classifyStock', () => {
  const base = { avgDailyDemand: 10, reorderPoint: 30, leadTimeDays: 3, hasEnoughHistory: true };

  it('CRITICAL_STOCKOUT when stock runs out before a delivery could arrive', () => {
    expect(classifyStock({ ...base, currentStock: 25, daysOfStock: 2.5 })).toBe('CRITICAL_STOCKOUT');
    expect(classifyStock({ ...base, currentStock: 0, daysOfStock: 0 })).toBe('CRITICAL_STOCKOUT');
  });

  it('REORDER_SOON at or within the buffer above the reorder point', () => {
    // ROP 30 + 2 days × 10 buffer = 50
    expect(classifyStock({ ...base, currentStock: 50, daysOfStock: 5 })).toBe('REORDER_SOON');
  });

  it('HEALTHY just above the buffer', () => {
    expect(classifyStock({ ...base, currentStock: 51, daysOfStock: 5.1 })).toBe('HEALTHY');
  });

  it('OVERSTOCKED beyond the overstock threshold or with no demand at all', () => {
    expect(classifyStock({ ...base, currentStock: 500, daysOfStock: 50 })).toBe('OVERSTOCKED');
    expect(classifyStock({ ...base, avgDailyDemand: 0, currentStock: 10, daysOfStock: Infinity })).toBe('OVERSTOCKED');
  });

  it('never marks a new SKU without history as overstocked', () => {
    expect(
      classifyStock({ ...base, avgDailyDemand: 0, currentStock: 10, daysOfStock: Infinity, hasEnoughHistory: false })
    ).toBe('HEALTHY');
  });
});

describe('computeForecast (end to end, constant demand of 10/day)', () => {
  // Constant demand → WMA 10, weekend ratio 1, σ 0, so safety stock 0 and ROP = 10 × lead time
  const flat = Array(30).fill(10);

  it('produces a 7-day forecast starting the day after history ends', () => {
    const f = computeForecast(product(), flat, HISTORY_END);
    expect(f.dailyForecast).toHaveLength(7);
    expect(f.dailyForecast[0].date).toBe('2026-12-11');
    expect(f.dailyForecast.every((d) => d.forecast === 10)).toBe(true);
    expect(f.forecast7DayTotal).toBe(70);
  });

  it('computes the inventory metrics from the formulas', () => {
    const f = computeForecast(product({ currentStock: 100, leadTimeDays: 3 }), flat, HISTORY_END);
    expect(f.avgDailyDemand).toBe(10);
    expect(f.safetyStock).toBe(0);
    expect(f.reorderPoint).toBe(30); // 10 × 3 + 0
    expect(f.daysOfStock).toBe(10); // 100 ÷ 10
    expect(f.status).toBe('HEALTHY');
    expect(f.recommendedQty).toBe(0); // healthy → nothing to order
  });

  it('recommends ordering up to lead time + review period when critical', () => {
    const f = computeForecast(product({ currentStock: 25, leadTimeDays: 3 }), flat, HISTORY_END);
    expect(f.status).toBe('CRITICAL_STOCKOUT');
    // order-up-to = 10 × (3 + 7) + 0 = 100 → 100 − 25 = 75
    expect(f.recommendedQty).toBe(75);
    expect(f.reorderCost).toBe(750); // 75 × ₹10
  });

  it('flags REORDER_SOON and OVERSTOCKED at the right stock levels', () => {
    expect(computeForecast(product({ currentStock: 40 }), flat, HISTORY_END).status).toBe('REORDER_SOON');
    expect(computeForecast(product({ currentStock: 500 }), flat, HISTORY_END).status).toBe('OVERSTOCKED');
  });

  it('adds safety stock when demand is volatile', () => {
    const volatile = Array.from({ length: 30 }, (_, i) => (i % 2 ? 5 : 15)); // mean 10, σ 5
    const f = computeForecast(product({ leadTimeDays: 4 }), volatile, HISTORY_END);
    // SS = 1.65 × 5 × √4 = 16.5 → rounded up to 17
    expect(f.demandStdDev).toBe(5);
    expect(f.safetyStock).toBe(17);
    expect(f.reorderPoint).toBeGreaterThan(Math.ceil(f.avgDailyDemand * 4));
  });

  it('shifts demand to weekends without inflating the weekly total', () => {
    const dates = datesEndingAt(HISTORY_END, 28);
    const series = dates.map((d) => (isWeekend(d) ? 15 : 10));
    const f = computeForecast(product(), series, HISTORY_END);

    const sat = f.dailyForecast.find((d) => d.date === '2026-12-12').forecast;
    const mon = f.dailyForecast.find((d) => d.date === '2026-12-14').forecast;
    expect(sat / mon).toBeCloseTo(1.5, 1);
    // 7 days of forecast ≈ 7 × WMA (small differences come from rounding to 0.1)
    expect(f.forecast7DayTotal).toBeCloseTo(7 * f.weightedMovingAverage, 0);
  });

  it('applies the festival boost to seasonal SKUs', () => {
    const f = computeForecast(product({ isSeasonal: true }), flat, HISTORY_END, { festivalMode: true });
    expect(f.eventMultiplier).toBe(1.5);
    expect(f.avgDailyDemand).toBe(15);
  });

  it('handles zero demand and short history without dividing by zero', () => {
    const dead = computeForecast(product({ currentStock: 10 }), Array(30).fill(0), HISTORY_END);
    expect(dead.daysOfStock).toBeNull(); // infinite cover
    expect(dead.status).toBe('OVERSTOCKED');

    const fresh = computeForecast(product({ currentStock: 10 }), [0, 0, 0], HISTORY_END);
    expect(fresh.lowConfidence).toBe(true);
    expect(fresh.status).toBe('HEALTHY');
  });
});

describe('byUrgency', () => {
  it('sorts by status severity, then by fewest days of stock', () => {
    const rows = [
      { id: 'healthy', forecast: { status: 'HEALTHY', daysOfStock: 10 } },
      { id: 'soon', forecast: { status: 'REORDER_SOON', daysOfStock: 4 } },
      { id: 'crit-2d', forecast: { status: 'CRITICAL_STOCKOUT', daysOfStock: 2 } },
      { id: 'crit-0.5d', forecast: { status: 'CRITICAL_STOCKOUT', daysOfStock: 0.5 } },
    ];
    expect(rows.sort(byUrgency).map((r) => r.id)).toEqual(['crit-0.5d', 'crit-2d', 'soon', 'healthy']);
  });
});
