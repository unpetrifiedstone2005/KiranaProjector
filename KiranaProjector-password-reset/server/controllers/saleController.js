import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import ApiError from '../utils/ApiError.js';
import { todayInStoreTZ } from '../utils/dates.js';

/**
 * POST /api/sales  { productId, quantity, date? }
 *
 * Stock is decremented with ONE conditional atomic update:
 *     findOneAndUpdate({ _id, currentStock: { $gte: qty } }, { $inc: { currentStock: -qty } })
 * MongoDB checks the condition and applies the decrement as a single operation, so two
 * cashiers selling the last packet at the same moment can't both succeed. A
 * "read stock → check in JS → save" approach has exactly that race.
 *
 * Multi-document transactions would need a replica set (a plain local mongod has none),
 * so if inserting the Sale fails after the decrement, we undo it with a compensating $inc.
 */
export async function createSale(req, res) {
  const { productId, quantity, date } = req.validated.body;

  const product = await Product.findOneAndUpdate(
    { _id: productId, currentStock: { $gte: quantity } },
    { $inc: { currentStock: -quantity } },
    { returnDocument: 'after' }
  );

  if (!product) {
    const existing = await Product.findById(productId).select('name currentStock unit');
    if (!existing) throw ApiError.notFound(`Product ${productId} not found`);
    throw ApiError.conflict(
      'INSUFFICIENT_STOCK',
      `Only ${existing.currentStock} ${existing.unit} of ${existing.name} in stock`,
      [{ location: 'body', field: 'quantity', message: `Cannot exceed available stock (${existing.currentStock})` }]
    );
  }

  let sale;
  try {
    sale = await Sale.create({
      product: product._id,
      quantity,
      date: date ?? todayInStoreTZ(),
      unitPrice: product.sellingPrice,
    });
  } catch (err) {
    await Product.updateOne({ _id: product._id }, { $inc: { currentStock: quantity } }); // compensate
    throw err;
  }

  res.status(201).json({
    success: true,
    data: { sale, product: { _id: product._id, name: product.name, currentStock: product.currentStock } },
  });
}

/**
 * POST /api/sales/bulk  { date?, items: [{ productId, quantity }] }
 * Backs the daily sales sheet: one date, many products, saved as a unit.
 *
 * All-or-nothing: each item uses the same atomic conditional decrement as a single
 * sale. If ANY item fails (unknown product or not enough stock), every decrement
 * already applied is reversed and nothing is saved, so the owner fixes the
 * flagged rows and saves again instead of guessing which half went through.
 */
export async function createBulkSales(req, res) {
  const { date, items } = req.validated.body;
  const saleDate = date ?? todayInStoreTZ();

  // The same product entered twice → one line with the summed quantity
  const merged = new Map();
  for (const { productId, quantity } of items) merged.set(productId, (merged.get(productId) ?? 0) + quantity);

  const applied = []; // { product, quantity } successfully decremented
  const details = [];

  for (const [productId, quantity] of merged) {
    const product = await Product.findOneAndUpdate(
      { _id: productId, currentStock: { $gte: quantity } },
      { $inc: { currentStock: -quantity } },
      { returnDocument: 'after' }
    );
    if (product) {
      applied.push({ product, quantity });
      continue;
    }
    const existing = await Product.findById(productId).select('name currentStock unit');
    details.push({
      location: 'body',
      field: 'quantity',
      productId,
      message: existing
        ? `${existing.name}: only ${existing.currentStock} ${existing.unit} in stock`
        : `Product ${productId} not found`,
    });
  }

  const rollback = () =>
    Promise.all(applied.map(({ product, quantity }) => Product.updateOne({ _id: product._id }, { $inc: { currentStock: quantity } })));

  if (details.length) {
    await rollback();
    throw ApiError.conflict('BULK_SALE_FAILED', `${details.length} item(s) could not be sold. Nothing was saved.`, details);
  }

  let sales;
  try {
    sales = await Sale.insertMany(
      applied.map(({ product, quantity }) => ({ product: product._id, quantity, date: saleDate, unitPrice: product.sellingPrice }))
    );
  } catch (err) {
    await rollback();
    throw err;
  }

  res.status(201).json({
    success: true,
    data: {
      count: sales.length,
      totalUnits: sales.reduce((s, x) => s + x.quantity, 0),
      totalAmount: Number(sales.reduce((s, x) => s + x.quantity * x.unitPrice, 0).toFixed(2)),
      products: applied.map(({ product }) => ({ _id: product._id, name: product.name, currentStock: product.currentStock })),
    },
  });
}

/** GET /api/sales?productId=&from=&to=&page=&limit=  (newest first, paginated) */
export async function listSales(req, res) {
  const { productId, from, to, page, limit } = req.validated.query;

  const filter = {};
  if (productId) filter.product = productId;
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) filter.date.$lte = new Date(`${to}T00:00:00.000Z`);
  }

  const [data, total] = await Promise.all([
    Sale.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('product', 'name skuCode unit'),
    Sale.countDocuments(filter),
  ]);

  res.json({ success: true, data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}
