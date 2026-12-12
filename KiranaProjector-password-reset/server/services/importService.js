/**
 * CSV import: bring a real shop's data into KiranaIQ in one go.
 *
 *  - Products CSV: one row per SKU. New SKU codes are created, existing ones updated
 *    (an "upsert" keyed on skuCode), so the same file can be re-uploaded safely.
 *  - Sales CSV: historical daily sales (date, skuCode, quantity). This feeds the
 *    forecast but does NOT change current stock: stock is today's shelf count,
 *    while history describes the past (when restocks also happened).
 *
 * Both imports are all-or-nothing: every row is validated first, and if any row is
 * invalid nothing is written and the errors are returned with their line numbers.
 *
 * The validation step is pure (no DB access), so it is unit-tested directly.
 */
import { z } from 'zod';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import ApiError from '../utils/ApiError.js';
import { csvToRecords } from '../utils/csv.js';
import { CATEGORIES } from '../config/constants.js';
import { addDays, toISODate, todayInStoreTZ } from '../utils/dates.js';

export const IMPORT_LIMITS = Object.freeze({
  MAX_ROWS: 20000,
  MAX_ERRORS_RETURNED: 50,
  MAX_HISTORY_DAYS: 730, // sales older than ~2 years add little to a 30-day forecast
});

// Accepted header spellings → canonical field (headers are normalised: lowercase, no spaces/_/-)
export const PRODUCT_COLUMNS = {
  skuCode: ['skucode', 'sku', 'code', 'itemcode'],
  name: ['name', 'productname', 'itemname', 'product', 'item'],
  category: ['category'],
  unit: ['unit', 'uom'],
  currentStock: ['currentstock', 'stock', 'qty', 'quantity', 'closingstock'],
  costPrice: ['costprice', 'cost', 'purchaseprice'],
  sellingPrice: ['sellingprice', 'price', 'mrp', 'saleprice'],
  leadTimeDays: ['leadtimedays', 'leadtime', 'leaddays'],
  isSeasonal: ['isseasonal', 'seasonal'],
};
const OPTIONAL_PRODUCT_COLUMNS = ['leadTimeDays', 'isSeasonal'];

export const SALES_COLUMNS = {
  date: ['date', 'saledate', 'billdate', 'invoicedate'],
  skuCode: ['skucode', 'sku', 'code', 'itemcode'],
  quantity: ['quantity', 'qty', 'units', 'unitssold'],
  unitPrice: ['unitprice', 'price', 'rate'],
};
const OPTIONAL_SALES_COLUMNS = ['unitPrice'];

/* ------------------------------------------------------------------ */
/* Lenient value parsing: real exports aren't tidy                    */
/* ------------------------------------------------------------------ */

const CATEGORY_LOOKUP = Object.fromEntries(CATEGORIES.map((c) => [c.toLowerCase().replace(/\s/g, ''), c]));
const UNIT_LOOKUP = { kg: 'kg', kgs: 'kg', kilogram: 'kg', l: 'L', ltr: 'L', litre: 'L', liter: 'L', pack: 'pack', pkt: 'pack', packet: 'pack', pcs: 'pack', pc: 'pack', piece: 'pack' };

const number = (label) =>
  z
    .string()
    .trim()
    .transform((s) => s.replace(/[₹,\s]/g, '')) // "₹1,250" → "1250"
    .pipe(z.coerce.number({ error: `${label} must be a number` }));

/**
 * Accepts YYYY-MM-DD (ISO) and DD-MM-YYYY / DD/MM/YYYY (common in Indian exports).
 * Returns a UTC-midnight Date, or null if the text isn't a real calendar date.
 */
export function parseFlexibleDate(text) {
  const s = String(text ?? '').trim();
  let y;
  let m;
  let d;
  let match;
  if ((match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = match;
  else if ((match = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/))) [, d, m, y] = match;
  else return null;

  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  // Reject rollovers such as 31-02-2026 → 3 March
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) return null;
  return date;
}

const productRowSchema = z.object({
  skuCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, { error: 'SKU code must be 3-20 chars: letters, digits or hyphen' }),
  name: z.string().trim().min(2, { error: 'Name must be at least 2 characters' }).max(100),
  category: z
    .string()
    .transform((s) => CATEGORY_LOOKUP[s.toLowerCase().replace(/\s/g, '')])
    .refine(Boolean, { error: `Category must be one of: ${CATEGORIES.join(', ')}` }),
  unit: z
    .string()
    .transform((s) => UNIT_LOOKUP[s.trim().toLowerCase()])
    .refine(Boolean, { error: 'Unit must be kg, L or pack' }),
  currentStock: number('Stock').pipe(z.number().int({ error: 'Stock must be a whole number' }).min(0, { error: 'Stock cannot be negative' })),
  costPrice: number('Cost price').pipe(z.number().min(0, { error: 'Cost price cannot be negative' })),
  sellingPrice: number('Selling price').pipe(z.number().min(0, { error: 'Selling price cannot be negative' })),
  leadTimeDays: z
    .string()
    .optional()
    .transform((s) => (s === undefined || s.trim() === '' ? '3' : s))
    .pipe(number('Lead time').pipe(z.number().int().min(1, { error: 'Lead time must be at least 1 day' }).max(60))),
  isSeasonal: z
    .string()
    .optional()
    .transform((s) => ['true', 'yes', 'y', '1'].includes((s ?? '').trim().toLowerCase())),
}).refine((p) => p.sellingPrice >= p.costPrice, { error: 'Selling price cannot be lower than cost price', path: ['sellingPrice'] });

/* ------------------------------------------------------------------ */
/* Pure validation                                                     */
/* ------------------------------------------------------------------ */

function checkStructure({ missing, rowCount }, optional) {
  const required = missing.filter((f) => !optional.includes(f));
  if (required.length) {
    throw ApiError.badRequest(`CSV is missing required column(s): ${required.join(', ')}`, [
      { location: 'csv', row: 1, field: required.join(', '), message: 'Missing column in the header row' },
    ]);
  }
  if (rowCount === 0) throw ApiError.badRequest('The CSV has a header but no data rows');
  if (rowCount > IMPORT_LIMITS.MAX_ROWS) {
    throw ApiError.badRequest(`Too many rows (${rowCount}). The limit is ${IMPORT_LIMITS.MAX_ROWS} per file; split the file.`);
  }
}

/** Validates product rows. Returns { products, errors }. A later row for the same SKU overrides an earlier one. */
export function validateProductRecords(records) {
  const errors = [];
  const bySku = new Map();

  for (const rec of records) {
    const result = productRowSchema.safeParse(rec);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({ location: 'csv', row: rec.__row, field: issue.path.join('.'), message: issue.message });
      }
    } else {
      bySku.set(result.data.skuCode, result.data);
    }
  }
  return { products: [...bySku.values()], errors };
}

/**
 * Validates sales rows against known products.
 * Rows for the same SKU + date are summed (billing exports often list each bill separately).
 * Returns { entries: [{ product, date, quantity, unitPrice }], errors }.
 */
export function validateSalesRecords(records, productsBySku, today = todayInStoreTZ()) {
  const errors = [];
  const merged = new Map();
  const oldest = addDays(today, -IMPORT_LIMITS.MAX_HISTORY_DAYS);
  const fail = (rec, field, message) => errors.push({ location: 'csv', row: rec.__row, field, message });

  for (const rec of records) {
    const sku = (rec.skuCode ?? '').toUpperCase();
    const product = productsBySku.get(sku);
    const date = parseFlexibleDate(rec.date);
    const quantity = Number(String(rec.quantity ?? '').replace(/[,\s]/g, ''));
    const priceText = (rec.unitPrice ?? '').replace(/[₹,\s]/g, '');
    const unitPrice = priceText === '' ? product?.sellingPrice : Number(priceText);

    const rowErrors = [];
    if (!sku) rowErrors.push(['skuCode', 'SKU code is required']);
    else if (!product) rowErrors.push(['skuCode', `Unknown SKU "${sku}". Add the product first (or import a products CSV)`]);
    if (!date) rowErrors.push(['date', `"${rec.date}" is not a valid date (use YYYY-MM-DD or DD-MM-YYYY)`]);
    else if (date > today) rowErrors.push(['date', 'Date cannot be in the future']);
    else if (date < oldest) rowErrors.push(['date', `Date is more than ${IMPORT_LIMITS.MAX_HISTORY_DAYS} days ago`]);
    if (!Number.isInteger(quantity) || quantity < 1) rowErrors.push(['quantity', 'Quantity must be a whole number, at least 1']);
    if (product && (Number.isNaN(unitPrice) || unitPrice < 0)) rowErrors.push(['unitPrice', 'Unit price must be a non-negative number']);
    rowErrors.forEach(([field, message]) => fail(rec, field, message));
    if (rowErrors.length) continue;

    const key = `${sku}|${toISODate(date)}`;
    const existing = merged.get(key);
    if (existing) existing.quantity += quantity;
    else merged.set(key, { product, date, quantity, unitPrice });
  }
  return { entries: [...merged.values()], errors };
}

function throwIfErrors(errors, rowCount) {
  if (!errors.length) return;
  const rowsWithErrors = new Set(errors.map((e) => e.row)).size;
  throw ApiError.badRequest(
    `${rowsWithErrors} of ${rowCount} rows have problems. Nothing was imported; fix them and upload again.`,
    errors.slice(0, IMPORT_LIMITS.MAX_ERRORS_RETURNED)
  );
}

/* ------------------------------------------------------------------ */
/* DB-backed imports                                                   */
/* ------------------------------------------------------------------ */

export async function importProductsCsv(text) {
  const parsed = csvToRecords(text, PRODUCT_COLUMNS);
  checkStructure(parsed, OPTIONAL_PRODUCT_COLUMNS);
  const { products, errors } = validateProductRecords(parsed.records);
  throwIfErrors(errors, parsed.rowCount);

  const existing = await Product.find({ skuCode: { $in: products.map((p) => p.skuCode) } }).select('skuCode');
  const existingSkus = new Set(existing.map((p) => p.skuCode));
  const toCreate = products.filter((p) => !existingSkus.has(p.skuCode));
  const toUpdate = products.filter((p) => existingSkus.has(p.skuCode));

  if (toCreate.length) await Product.insertMany(toCreate);
  if (toUpdate.length) {
    // Rows are already fully validated above (including the price rule), so a plain $set is safe
    await Product.bulkWrite(toUpdate.map(({ skuCode, ...fields }) => ({ updateOne: { filter: { skuCode }, update: { $set: fields } } })));
  }

  return { rows: parsed.rowCount, created: toCreate.length, updated: toUpdate.length };
}

export async function importSalesCsv(text) {
  const parsed = csvToRecords(text, SALES_COLUMNS);
  checkStructure(parsed, OPTIONAL_SALES_COLUMNS);

  const skus = [...new Set(parsed.records.map((r) => (r.skuCode ?? '').toUpperCase()).filter(Boolean))];
  const products = await Product.find({ skuCode: { $in: skus } });
  const productsBySku = new Map(products.map((p) => [p.skuCode, p]));

  const { entries, errors } = validateSalesRecords(parsed.records, productsBySku);
  throwIfErrors(errors, parsed.rowCount);

  // Idempotent: replace existing sales for the same SKU + day, so re-uploading
  // a file (or an overlapping one) never double-counts.
  const datesByProduct = new Map();
  for (const e of entries) {
    const id = String(e.product._id);
    if (!datesByProduct.has(id)) datesByProduct.set(id, []);
    datesByProduct.get(id).push(e.date);
  }
  const { deletedCount } = await Sale.deleteMany({
    $or: [...datesByProduct].map(([id, dates]) => ({ product: new mongoose.Types.ObjectId(id), date: { $in: dates } })),
  });

  await Sale.insertMany(entries.map((e) => ({ product: e.product._id, quantity: e.quantity, date: e.date, unitPrice: e.unitPrice })));

  // The forecast ignores days before a product's createdAt (so a brand-new SKU isn't
  // diluted by fake zero days). Imported history proves the product existed earlier,
  // so move createdAt back to the first imported day. Raw driver: Mongoose treats
  // createdAt as immutable.
  for (const [id, dates] of datesByProduct) {
    const earliest = new Date(Math.min(...dates.map((d) => d.getTime())));
    await Product.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id), createdAt: { $gt: earliest } },
      { $set: { createdAt: earliest } }
    );
  }

  const times = entries.map((e) => e.date.getTime());
  return {
    rows: parsed.rowCount,
    salesImported: entries.length,
    replaced: deletedCount,
    products: datesByProduct.size,
    totalUnits: entries.reduce((s, e) => s + e.quantity, 0),
    from: toISODate(new Date(Math.min(...times))),
    to: toISODate(new Date(Math.max(...times))),
  };
}

