/**
 * Unit tests for CSV parsing and import validation (pure functions, no database).
 */
import { describe, expect, it } from 'vitest';
import { csvToRecords, normalizeHeader, parseCsv } from '../utils/csv.js';
import {
  PRODUCT_COLUMNS,
  SALES_COLUMNS,
  parseFlexibleDate,
  validateProductRecords,
  validateSalesRecords,
} from '../services/importService.js';

const TODAY = new Date('2026-12-12T00:00:00.000Z');

describe('parseCsv', () => {
  it('parses quoted fields, escaped quotes, CRLF and a BOM', () => {
    const text = '﻿name,price\r\n"Lay\'s, Classic",20\r\n"Say ""hi""",5\n';
    expect(parseCsv(text)).toEqual([
      ['name', 'price'],
      ["Lay's, Classic", '20'],
      ['Say "hi"', '5'],
    ]);
  });

  it('handles a missing trailing newline and skips blank lines', () => {
    expect(parseCsv('a,b\n\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('keeps empty fields', () => {
    expect(parseCsv('a,b,c\n1,,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '3'],
    ]);
  });
});

describe('csvToRecords', () => {
  it('maps header aliases case-insensitively and records line numbers', () => {
    const { records, missing } = csvToRecords('Bill Date,SKU,Qty\n01-12-2026,atta-5kg,3', SALES_COLUMNS);
    expect(records).toEqual([{ __row: 2, date: '01-12-2026', skuCode: 'atta-5kg', quantity: '3' }]);
    expect(missing).toEqual(['unitPrice']); // optional column, reported but not required
  });

  it('normalises headers', () => {
    expect(normalizeHeader(' Selling_Price ')).toBe('sellingprice');
  });
});

describe('parseFlexibleDate', () => {
  it('accepts ISO and Indian day-first formats', () => {
    expect(parseFlexibleDate('2026-12-01')?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(parseFlexibleDate('01-12-2026')?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(parseFlexibleDate('1/12/2026')?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('rejects impossible or unsupported dates', () => {
    expect(parseFlexibleDate('31-02-2026')).toBeNull(); // would silently roll over to March
    expect(parseFlexibleDate('12/31/2026')).toBeNull(); // US month-first: month 31 doesn't exist
    expect(parseFlexibleDate('yesterday')).toBeNull();
    expect(parseFlexibleDate('')).toBeNull();
  });
});

describe('validateProductRecords', () => {
  const csv = (body) => csvToRecords(`sku,name,category,unit,stock,cost,mrp,lead time,seasonal\n${body}`, PRODUCT_COLUMNS).records;

  it('normalises messy but valid values', () => {
    const { products, errors } = validateProductRecords(csv('atta-5kg,Aashirvaad Atta,staples,Pkt,"1,200",245,₹275,,yes'));
    expect(errors).toEqual([]);
    expect(products[0]).toEqual({
      skuCode: 'ATTA-5KG',
      name: 'Aashirvaad Atta',
      category: 'Staples',
      unit: 'pack',
      currentStock: 1200,
      costPrice: 245,
      sellingPrice: 275,
      leadTimeDays: 3, // blank → default
      isSeasonal: true,
    });
  });

  it('reports every problem with its line number', () => {
    const { errors } = validateProductRecords(csv('ok-1,Good Item,Dairy,L,5,10,12,2,no\nx,Y,Toys,box,-1,50,40,0,no'));
    expect(errors.every((e) => e.row === 3)).toBe(true);
    expect(errors.map((e) => e.field)).toEqual(expect.arrayContaining(['skuCode', 'name', 'category', 'unit', 'currentStock', 'leadTimeDays']));
  });

  it('applies the selling ≥ cost rule', () => {
    const { errors } = validateProductRecords(csv('sku-1,Item One,Snacks,pack,5,50,40,3,no'));
    expect(errors).toEqual([expect.objectContaining({ row: 2, field: 'sellingPrice' })]);
  });

  it('keeps the last row when a SKU appears twice', () => {
    const { products } = validateProductRecords(csv('sku-1,First,Snacks,pack,5,10,12,3,no\nsku-1,Second,Snacks,pack,9,10,12,3,no'));
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ name: 'Second', currentStock: 9 });
  });
});

describe('validateSalesRecords', () => {
  const productsBySku = new Map([['ATTA-5KG', { _id: 'p1', skuCode: 'ATTA-5KG', sellingPrice: 275 }]]);
  const csv = (body) => csvToRecords(`date,sku,qty,price\n${body}`, SALES_COLUMNS).records;

  it('sums rows for the same SKU and day and defaults the price', () => {
    const { entries, errors } = validateSalesRecords(csv('2026-12-01,atta-5kg,3,\n01-12-2026,ATTA-5KG,2,\n2026-12-02,atta-5kg,1,260'), productsBySku, TODAY);
    expect(errors).toEqual([]);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ quantity: 5, unitPrice: 275 });
    expect(entries[1]).toMatchObject({ quantity: 1, unitPrice: 260 });
  });

  it('flags unknown SKUs, bad dates, future dates and bad quantities', () => {
    const { entries, errors } = validateSalesRecords(
      csv('2026-12-01,nope-1,1,\n2026-13-01,atta-5kg,1,\n2026-12-20,atta-5kg,1,\n2026-12-01,atta-5kg,0,\n2026-12-01,atta-5kg,2.5,'),
      productsBySku,
      TODAY
    );
    expect(entries).toEqual([]);
    expect(errors.map((e) => [e.row, e.field])).toEqual([
      [2, 'skuCode'],
      [3, 'date'],
      [4, 'date'],
      [5, 'quantity'],
      [6, 'quantity'],
    ]);
  });

  it('rejects history older than the import window', () => {
    const { errors } = validateSalesRecords(csv('2020-01-01,atta-5kg,1,'), productsBySku, TODAY);
    expect(errors[0].message).toMatch(/days ago/);
  });
});
