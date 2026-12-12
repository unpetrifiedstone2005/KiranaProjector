/**
 * API tests for the daily sales sheet (POST /api/sales/bulk) and CSV import
 * (POST /api/import/products, POST /api/import/sales).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import { addDays, toISODate, todayInStoreTZ } from '../utils/dates.js';
import { loginAs, useTestDatabase } from './helpers/testDb.js';

const app = createApp();
useTestDatabase();

// Every request goes through an agent logged in as the owner (owners may do everything).
// Login and role rules themselves are tested in auth.test.js.
let api;
beforeAll(async () => {
  api = await loginAs(app, 'owner');
});

const daysAgo = (n) => toISODate(addDays(todayInStoreTZ(), -n));

async function makeProduct(overrides = {}) {
  return Product.create({
    name: 'Parle-G 250g',
    skuCode: 'SNK-PARLEG',
    category: 'Snacks',
    unit: 'pack',
    currentStock: 50,
    costPrice: 22,
    sellingPrice: 25,
    leadTimeDays: 3,
    ...overrides,
  });
}

const postCsv = (path, csv) => api.post(path).set('Content-Type', 'text/csv').send(csv);

/* ---------------- daily sales sheet ---------------- */

describe('POST /api/sales/bulk (daily sales sheet)', () => {
  it('saves several products at once and deducts each stock', async () => {
    const a = await makeProduct({ skuCode: 'A-1', currentStock: 10, sellingPrice: 25 });
    const b = await makeProduct({ skuCode: 'B-1', currentStock: 5, sellingPrice: 40 });

    const res = await api
      .post('/api/sales/bulk')
      .send({ date: daysAgo(1), items: [{ productId: a.id, quantity: 4 }, { productId: b.id, quantity: 2 }] });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ count: 2, totalUnits: 6, totalAmount: 180 }); // 4×25 + 2×40
    expect((await Product.findById(a.id)).currentStock).toBe(6);
    expect((await Product.findById(b.id)).currentStock).toBe(3);
    const sales = await Sale.find();
    expect(sales.every((s) => toISODate(s.date) === daysAgo(1))).toBe(true);
  });

  it('merges the same product entered twice', async () => {
    const a = await makeProduct({ currentStock: 10 });
    const res = await api
      .post('/api/sales/bulk')
      .send({ items: [{ productId: a.id, quantity: 3 }, { productId: a.id, quantity: 2 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.count).toBe(1);
    expect((await Product.findById(a.id)).currentStock).toBe(5);
  });

  it('is all-or-nothing: one short item rolls back every other item', async () => {
    const ok = await makeProduct({ skuCode: 'OK-1', currentStock: 10 });
    const short = await makeProduct({ skuCode: 'SHORT-1', currentStock: 1 });

    const res = await api
      .post('/api/sales/bulk')
      .send({ items: [{ productId: ok.id, quantity: 4 }, { productId: short.id, quantity: 3 }] });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BULK_SALE_FAILED');
    expect(res.body.error.details).toEqual([expect.objectContaining({ productId: short.id })]);
    expect((await Product.findById(ok.id)).currentStock).toBe(10); // rolled back
    expect((await Product.findById(short.id)).currentStock).toBe(1);
    expect(await Sale.countDocuments()).toBe(0);
  });

  it('validates the payload', async () => {
    const empty = await api.post('/api/sales/bulk').send({ items: [] });
    expect(empty.status).toBe(400);

    const a = await makeProduct();
    const future = await api
      .post('/api/sales/bulk')
      .send({ date: toISODate(addDays(todayInStoreTZ(), 3)), items: [{ productId: a.id, quantity: 1 }] });
    expect(future.status).toBe(400);
    expect(future.body.error.details[0].field).toBe('date');
  });
});

/* ---------------- products CSV ---------------- */

describe('POST /api/import/products', () => {
  const header = 'skuCode,name,category,unit,currentStock,costPrice,sellingPrice,leadTimeDays,isSeasonal';

  it('creates new SKUs and updates existing ones by SKU code', async () => {
    await makeProduct({ skuCode: 'SNK-PARLEG', currentStock: 50, sellingPrice: 25 });
    const csv = [
      header,
      'snk-parleg,Parle-G 250g,Snacks,pack,80,22,26,3,no', // existing → updated
      'DRY-PANEER,Amul Paneer 200g,dairy,Pkt,"1,000",80,95,,no', // new, messy but valid
    ].join('\n');

    const res = await postCsv('/api/import/products', csv);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ rows: 2, created: 1, updated: 1 });

    const parle = await Product.findOne({ skuCode: 'SNK-PARLEG' });
    expect(parle).toMatchObject({ currentStock: 80, sellingPrice: 26 });
    const paneer = await Product.findOne({ skuCode: 'DRY-PANEER' });
    expect(paneer).toMatchObject({ category: 'Dairy', unit: 'pack', currentStock: 1000, leadTimeDays: 3 });
  });

  it('imports nothing when any row is invalid, and reports line numbers', async () => {
    const csv = [header, 'GOOD-1,Good Item,Snacks,pack,5,10,12,3,no', 'BAD-1,Bad Item,Toys,pack,5,10,12,3,no'].join('\n');
    const res = await postCsv('/api/import/products', csv);
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ location: 'csv', row: 3, field: 'category' })]);
    expect(await Product.countDocuments()).toBe(0);
  });

  it('explains a missing required column', async () => {
    const res = await postCsv('/api/import/products', 'skuCode,name\nA-1,Thing');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/category/);
  });

  it('rejects a non-CSV body', async () => {
    const res = await api.post('/api/import/products').send({ not: 'csv' });
    expect(res.status).toBe(400);
  });
});

/* ---------------- sales CSV ---------------- */

describe('POST /api/import/sales', () => {
  const salesCsv = (rows) => ['date,skuCode,quantity', ...rows].join('\n');

  it('imports history without touching current stock, and the forecast uses it', async () => {
    const p = await makeProduct({ currentStock: 5, leadTimeDays: 3 }); // created today
    const rows = Array.from({ length: 30 }, (_, i) => `${daysAgo(i + 1)},snk-parleg,10`);

    const res = await postCsv('/api/import/sales', salesCsv(rows));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ rows: 30, salesImported: 30, replaced: 0, products: 1, totalUnits: 300, from: daysAgo(30), to: daysAgo(1) });
    expect((await Product.findById(p.id)).currentStock).toBe(5); // history doesn't change today's stock

    // createdAt moved back, so all 30 imported days count towards the forecast
    const product = await api.get(`/api/products/${p.id}`);
    expect(product.body.data.forecast).toMatchObject({ observedDays: 30, avgDailyDemand: 10, status: 'CRITICAL_STOCKOUT' });
  });

  it('sums repeated rows and never double-counts when the same file is uploaded again', async () => {
    await makeProduct();
    const csv = salesCsv([`${daysAgo(2)},SNK-PARLEG,3`, `${daysAgo(2)},SNK-PARLEG,2`, `${daysAgo(1)},SNK-PARLEG,4`]);

    const first = await postCsv('/api/import/sales', csv);
    expect(first.body.data).toMatchObject({ salesImported: 2, totalUnits: 9 });

    const again = await postCsv('/api/import/sales', csv);
    expect(again.body.data).toMatchObject({ salesImported: 2, replaced: 2 });
    const total = await Sale.aggregate([{ $group: { _id: null, units: { $sum: '$quantity' } } }]);
    expect(total[0].units).toBe(9);
  });

  it('rejects unknown SKUs and imports nothing', async () => {
    await makeProduct();
    const res = await postCsv('/api/import/sales', salesCsv([`${daysAgo(1)},SNK-PARLEG,3`, `${daysAgo(1)},NOPE-1,3`]));
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ row: 3, field: 'skuCode' })]);
    expect(await Sale.countDocuments()).toBe(0);
  });
});
