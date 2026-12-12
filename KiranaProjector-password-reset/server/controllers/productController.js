import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import ApiError from '../utils/ApiError.js';
import { STOCK_STATUS } from '../config/constants.js';
import { forecastProducts } from '../services/forecastService.js';

// UI filter group → engine statuses
const STATUS_GROUPS = {
  stockout_risk: [STOCK_STATUS.CRITICAL_STOCKOUT, STOCK_STATUS.REORDER_SOON],
  healthy: [STOCK_STATUS.HEALTHY],
  overstocked: [STOCK_STATUS.OVERSTOCKED],
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function findProductOr404(id) {
  const product = await Product.findById(id);
  if (!product) throw ApiError.notFound(`Product ${id} not found`);
  return product;
}

/** GET /api/products?search=&category=&stockStatus=&festival= */
export async function listProducts(req, res) {
  const { search, category, stockStatus, festival } = req.validated.query;

  const filter = {};
  if (category) filter.category = category;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i'); // escape so "(" or "." can't break or abuse the regex
    filter.$or = [{ name: rx }, { skuCode: rx }];
  }

  const products = await Product.find(filter).sort({ name: 1 });
  let data = await forecastProducts(products, { festivalMode: festival });

  // Stock status is computed rather than stored, so it is filtered after forecasting
  if (stockStatus) data = data.filter((p) => STATUS_GROUPS[stockStatus].includes(p.forecast.status));

  res.json({ success: true, data, meta: { count: data.length } });
}

/** GET /api/products/:id */
export async function getProduct(req, res) {
  const product = await findProductOr404(req.validated.params.id);
  const [data] = await forecastProducts([product]);
  res.json({ success: true, data });
}

/** POST /api/products */
export async function createProduct(req, res) {
  const product = await Product.create(req.validated.body);
  res.status(201).location(`/api/products/${product._id}`).json({ success: true, data: product });
}

/** PATCH /api/products/:id (partial update) */
export async function updateProduct(req, res) {
  const product = await findProductOr404(req.validated.params.id);
  // Load, assign, save (not findByIdAndUpdate) so the schema's cross-field hook
  // (sellingPrice ≥ costPrice) runs against the merged old + new values.
  product.set(req.validated.body);
  await product.save();
  res.json({ success: true, data: product });
}

/** DELETE /api/products/:id (also removes the product's sales history) */
export async function deleteProduct(req, res) {
  const product = await findProductOr404(req.validated.params.id);
  const { deletedCount } = await Sale.deleteMany({ product: product._id });
  await product.deleteOne();
  res.json({ success: true, data: { _id: product._id, deletedSales: deletedCount } });
}

/**
 * POST /api/products/:id/restock  { quantity? }
 * Backs the "Mark Restocked" button. Without a quantity it uses the engine's recommendation.
 */
export async function restockProduct(req, res) {
  const product = await findProductOr404(req.validated.params.id);
  let { quantity } = req.validated.body;

  if (quantity === undefined) {
    const [withForecast] = await forecastProducts([product]);
    quantity = withForecast.forecast.recommendedQty;
    if (quantity <= 0) {
      throw ApiError.conflict('NO_RESTOCK_NEEDED', 'No restock is recommended for this product; pass an explicit quantity');
    }
  }

  // Atomic $inc so a concurrent sale between read and write can't be lost
  const updated = await Product.findByIdAndUpdate(
    product._id,
    { $inc: { currentStock: quantity } },
    { returnDocument: 'after', runValidators: true }
  );
  const [data] = await forecastProducts([updated]);
  res.json({ success: true, data, meta: { restockedQty: quantity } });
}
