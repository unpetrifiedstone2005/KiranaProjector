/**
 * API integration tests: real Express app + real MongoDB, driven with supertest.
 * Which database is used (and the safety guard) is explained in helpers/testDb.js.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import { addDays, toISODate, todayInStoreTZ } from '../utils/dates.js';
import { addHistory, useTestDatabase } from './helpers/testDb.js';

const app = createApp();
useTestDatabase();

/* ---------------- helpers ---------------- */

const validProduct = (overrides = {}) => ({
  name: 'Tata Salt 1kg',
  skuCode: 'stp-salt-1kg',
  category: 'Staples',
  unit: 'kg',
  currentStock: 50,
  costPrice: 25,
  sellingPrice: 28,
  leadTimeDays: 3,
  ...overrides,
});

async function createProduct(overrides) {
  const res = await request(app).post('/api/products').send(validProduct(overrides));
  expect(res.status).toBe(201);
  return res.body.data;
}

/* ---------------- products ---------------- */

describe('Products API', () => {
  it('creates a product, normalising the SKU and applying defaults', async () => {
    const res = await request(app).post('/api/products').send(validProduct({ leadTimeDays: undefined }));
    expect(res.status).toBe(201);
    expect(res.headers.location).toMatch(/^\/api\/products\/[0-9a-f]{24}$/);
    expect(res.body.data).toMatchObject({ skuCode: 'STP-SALT-1KG', leadTimeDays: 3, isSeasonal: false, inventoryValue: 1250 });
  });

  it('rejects invalid input with field-level details', async () => {
    const res = await request(app)
      .post('/api/products')
      .send({ name: 'X', skuCode: '!', category: 'Toys', unit: 'g', costPrice: -1, sellingPrice: 5, hack: true });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'skuCode', 'category', 'unit', 'costPrice']));
  });

  it('rejects a selling price below cost', async () => {
    const res = await request(app).post('/api/products').send(validProduct({ costPrice: 30, sellingPrice: 20 }));
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('sellingPrice');
  });

  it('returns 409 for a duplicate SKU code', async () => {
    await createProduct();
    const res = await request(app).post('/api/products').send(validProduct({ name: 'Another salt' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_KEY');
  });

  it('PATCH updates only the fields sent', async () => {
    const p = await createProduct({ currentStock: 42 });
    const res = await request(app).patch(`/api/products/${p._id}`).send({ name: 'Tata Salt (new pack)' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Tata Salt (new pack)');
    expect(res.body.data.currentStock).toBe(42); // not reset to a default
  });

  it('PATCH checks the price rule against the stored cost price', async () => {
    const p = await createProduct({ costPrice: 25, sellingPrice: 28 });
    const res = await request(app).patch(`/api/products/${p._id}`).send({ sellingPrice: 20 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('searches case-insensitively and filters by category', async () => {
    await createProduct();
    await createProduct({ name: 'Aashirvaad Atta 5kg', skuCode: 'STP-ATTA-5KG', unit: 'pack' });
    await createProduct({ name: 'Amul Butter', skuCode: 'DRY-BUTR', category: 'Dairy', unit: 'pack' });

    const search = await request(app).get('/api/products?search=aash');
    expect(search.body.data.map((p) => p.skuCode)).toEqual(['STP-ATTA-5KG']);

    const dairy = await request(app).get('/api/products?category=Dairy');
    expect(dairy.body.meta.count).toBe(1);

    // Regex characters are escaped, so this is a literal search, not an error
    const weird = await request(app).get('/api/products?search=' + encodeURIComponent('(atta'));
    expect(weird.status).toBe(200);
  });

  it('filters by computed stock status and attaches a forecast to each product', async () => {
    const risky = await createProduct({ skuCode: 'RISKY-1', currentStock: 5 });
    const healthy = await createProduct({ skuCode: 'OK-1', currentStock: 60 });
    await addHistory(risky._id, 10);
    await addHistory(healthy._id, 10);

    const res = await request(app).get('/api/products?stockStatus=stockout_risk');
    expect(res.body.data.map((p) => p.skuCode)).toEqual(['RISKY-1']);
    expect(res.body.data[0].forecast.status).toBe('CRITICAL_STOCKOUT');
  });

  it('returns 404 for a missing product and 400 for a malformed id', async () => {
    const missing = await request(app).get(`/api/products/${new mongoose.Types.ObjectId()}`);
    expect(missing.status).toBe(404);
    const bad = await request(app).get('/api/products/not-an-id');
    expect(bad.status).toBe(400);
  });

  it('deleting a product also deletes its sales', async () => {
    const p = await createProduct();
    await addHistory(p._id, 2, 5);
    const res = await request(app).delete(`/api/products/${p._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deletedSales).toBe(5);
    expect(await Sale.countDocuments({ product: p._id })).toBe(0);
  });
});

/* ---------------- sales ---------------- */

describe('Sales API', () => {
  it('logs a sale, deducts stock and snapshots the price', async () => {
    const p = await createProduct({ currentStock: 10, sellingPrice: 28 });
    const res = await request(app).post('/api/sales').send({ productId: p._id, quantity: 3 });
    expect(res.status).toBe(201);
    expect(res.body.data.product.currentStock).toBe(7);
    expect(res.body.data.sale).toMatchObject({ quantity: 3, unitPrice: 28, totalAmount: 84 });
    expect(toISODate(new Date(res.body.data.sale.date))).toBe(toISODate(todayInStoreTZ()));
  });

  it('refuses to oversell and leaves stock untouched', async () => {
    const p = await createProduct({ currentStock: 2 });
    const res = await request(app).post('/api/sales').send({ productId: p._id, quantity: 5 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await Product.findById(p._id)).currentStock).toBe(2);
    expect(await Sale.countDocuments()).toBe(0);
  });

  it('never lets concurrent sales push stock below zero', async () => {
    const p = await createProduct({ currentStock: 5 });
    // 5 simultaneous sales of 2 units with only 5 in stock: exactly 2 can succeed
    const results = await Promise.all(
      Array.from({ length: 5 }, () => request(app).post('/api/sales').send({ productId: p._id, quantity: 2 }))
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 201, 409, 409, 409]);
    expect((await Product.findById(p._id)).currentStock).toBe(1);
    expect(await Sale.countDocuments()).toBe(2);
  });

  it('validates the product, quantity and date', async () => {
    const p = await createProduct();
    const future = toISODate(addDays(todayInStoreTZ(), 2));

    const res = await request(app).post('/api/sales').send({ productId: p._id, quantity: 0, date: future });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['date', 'quantity']);

    const missing = await request(app).post('/api/sales').send({ productId: new mongoose.Types.ObjectId().toString(), quantity: 1 });
    expect(missing.status).toBe(404);
  });

  it('lists sales newest first with pagination', async () => {
    const p = await createProduct();
    await addHistory(p._id, 1, 25);
    const res = await request(app).get('/api/sales?limit=10&page=2');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(10);
    expect(res.body.meta).toMatchObject({ page: 2, limit: 10, total: 25, totalPages: 3 });
    expect(res.body.data[0].product.skuCode).toBe('STP-SALT-1KG');
  });
});

/* ---------------- restock ---------------- */

describe('Restock', () => {
  it('uses the recommended quantity when none is given', async () => {
    const p = await createProduct({ currentStock: 5, leadTimeDays: 3 });
    await addHistory(p._id, 10); // constant 10/day → order-up-to 10 × (3 + 7) = 100
    const res = await request(app).post(`/api/products/${p._id}/restock`).send({});
    expect(res.status).toBe(200);
    expect(res.body.meta.restockedQty).toBe(95);
    expect(res.body.data.currentStock).toBe(100);
    expect(res.body.data.forecast.status).toBe('HEALTHY');
  });

  it('accepts an explicit quantity, and refuses a pointless automatic restock', async () => {
    const p = await createProduct({ currentStock: 500 });
    const auto = await request(app).post(`/api/products/${p._id}/restock`).send({});
    expect(auto.status).toBe(409);
    expect(auto.body.error.code).toBe('NO_RESTOCK_NEEDED');

    const manual = await request(app).post(`/api/products/${p._id}/restock`).send({ quantity: 12 });
    expect(manual.body.data.currentStock).toBe(512);
  });
});

/* ---------------- analytics ---------------- */

describe('Analytics API', () => {
  beforeEach(async () => {
    const critical = await createProduct({ skuCode: 'CRIT-1', currentStock: 5, costPrice: 10, sellingPrice: 12 });
    const soon = await createProduct({ skuCode: 'SOON-1', currentStock: 40, costPrice: 10, sellingPrice: 12 });
    const over = await createProduct({ skuCode: 'OVER-1', currentStock: 900, costPrice: 10, sellingPrice: 12 });
    await addHistory(critical._id, 10);
    await addHistory(soon._id, 10);
    await addHistory(over._id, 10);
  });

  it('summarises KPI counts and inventory value', async () => {
    const res = await request(app).get('/api/analytics/summary');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      totalSkus: 3,
      criticalStockouts: 1,
      reorderSoon: 1,
      overstocked: 1,
      totalInventoryValue: 9450, // (5 + 40 + 900) × ₹10
    });
  });

  it('lists reorder recommendations, most urgent first', async () => {
    const res = await request(app).get('/api/analytics/reorders');
    expect(res.body.data.map((r) => r.skuCode)).toEqual(['CRIT-1', 'SOON-1']);
    expect(res.body.data[0].recommendedQty).toBe(95);
  });

  it('returns 14 days of actuals + 7 days of forecast for the chart', async () => {
    const product = await Product.findOne({ skuCode: 'CRIT-1' });
    const res = await request(app).get(`/api/analytics/forecast/${product._id}`);
    expect(res.status).toBe(200);
    const { series, metrics } = res.body.data;
    expect(series).toHaveLength(21);
    expect(series.filter((p) => p.actual !== null)).toHaveLength(14);
    expect(series.slice(14).every((p) => p.forecast === 10)).toBe(true);
    expect(metrics.status).toBe('CRITICAL_STOCKOUT');
  });

  it('festival mode raises the forecast', async () => {
    const normal = await request(app).get('/api/analytics/reorders');
    const festive = await request(app).get('/api/analytics/reorders?festival=true');
    expect(festive.body.data[0].avgDailyDemand).toBeGreaterThan(normal.body.data[0].avgDailyDemand);
  });
});

/* ---------------- infrastructure ---------------- */

describe('Error handling & health', () => {
  it('reports health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('up');
  });

  it('returns a consistent 404 shape for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });

  it('rejects malformed JSON', async () => {
    const res = await request(app).post('/api/products').set('Content-Type', 'application/json').send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});