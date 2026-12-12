/**
 * KiranaIQ seed script
 * --------------------
 * Wipes the Product and Sale collections and writes:
 *   - 15 realistic Indian kirana SKUs
 *   - 45 days of daily sales history per SKU (ending yesterday)
 *
 * The data is synthetic but follows a demand model, so the dashboard has real patterns:
 *
 *   expected demand(day) = baseDaily
 *                        × weekendBoost   (Sat/Sun only)
 *                        × (1 + trend × daysElapsed)   (slow growth/decline)
 *   actual units sold    = Poisson(expected demand)
 *
 * Why Poisson? Retail unit sales are counts of independent purchases. Poisson gives
 * whole numbers, can't go negative, and produces natural "0 sold today" days for slow movers.
 *
 * A seeded PRNG (mulberry32) makes every run produce identical data, so screenshots,
 * demos and tests stay reproducible.
 *
 * Run: npm run seed   (refuses to run when NODE_ENV=production unless --force is passed)
 */
import 'dotenv/config';
import { connectDB, disconnectDB } from './config/db.js';
import Product from './models/Product.js';
import Sale from './models/Sale.js';
import User from './models/User.js';
import { addDays, isWeekend, todayInStoreTZ } from './utils/dates.js';

const HISTORY_DAYS = 45;
const RANDOM_SEED = 20261211;

// Deterministic PRNG: returns floats in [0, 1)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(RANDOM_SEED);

// Knuth's Poisson sampler: multiply uniforms until the product drops below e^(-λ).
// Fine for the small λ values used here (< 50).
function poisson(lambda) {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rand();
  } while (p > limit);
  return k - 1;
}

/**
 * Catalogue + demand profile.
 *   baseDaily    : average units sold on a normal weekday
 *   weekendBoost : Sat/Sun multiplier (snacks and cold drinks spike hardest)
 *   trend        : fractional change per day (+0.004 ≈ +18% over 45 days)
 *   currentStock : stock on hand *today*, chosen so each SKU lands in a deliberate
 *                  state (see `intent`, a comment only; Phase 2 computes real statuses)
 */
const CATALOGUE = [
  // ---- Staples ----
  { name: 'Aashirvaad Whole Wheat Atta 5kg', skuCode: 'STP-ATTA-5KG', category: 'Staples', unit: 'pack',
    costPrice: 245, sellingPrice: 275, leadTimeDays: 4, isSeasonal: false, currentStock: 26,
    baseDaily: 4.5, weekendBoost: 1.25, trend: 0, intent: 'REORDER_SOON' },
  { name: 'Tata Salt 1kg', skuCode: 'STP-SALT-1KG', category: 'Staples', unit: 'kg',
    costPrice: 25, sellingPrice: 28, leadTimeDays: 5, isSeasonal: false, currentStock: 70,
    baseDaily: 6, weekendBoost: 1.1, trend: 0, intent: 'HEALTHY' },
  { name: 'Fortune Sunflower Oil 1L', skuCode: 'STP-OIL-1L', category: 'Staples', unit: 'L',
    costPrice: 150, sellingPrice: 170, leadTimeDays: 5, isSeasonal: false, currentStock: 95,
    baseDaily: 1.2, weekendBoost: 1.2, trend: -0.002, intent: 'OVERSTOCKED' },
  { name: 'India Gate Basmati Rice 1kg', skuCode: 'STP-RICE-1KG', category: 'Staples', unit: 'kg',
    costPrice: 120, sellingPrice: 145, leadTimeDays: 5, isSeasonal: false, currentStock: 40,
    baseDaily: 2.5, weekendBoost: 1.3, trend: 0, intent: 'HEALTHY' },

  // ---- Dairy ---- (short lead times: delivered daily/alternate days)
  { name: 'Amul Taaza Toned Milk 1L', skuCode: 'DRY-MILK-1L', category: 'Dairy', unit: 'L',
    costPrice: 64, sellingPrice: 68, leadTimeDays: 1, isSeasonal: false, currentStock: 8,
    baseDaily: 22, weekendBoost: 1.15, trend: 0.001, intent: 'CRITICAL_STOCKOUT' },
  { name: 'Amul Butter 100g', skuCode: 'DRY-BUTR-100', category: 'Dairy', unit: 'pack',
    costPrice: 54, sellingPrice: 58, leadTimeDays: 2, isSeasonal: false, currentStock: 35,
    baseDaily: 5, weekendBoost: 1.3, trend: 0, intent: 'HEALTHY' },
  { name: 'Mother Dairy Dahi 400g', skuCode: 'DRY-DAHI-400', category: 'Dairy', unit: 'pack',
    costPrice: 42, sellingPrice: 47, leadTimeDays: 1, isSeasonal: false, currentStock: 12,
    baseDaily: 7, weekendBoost: 1.2, trend: 0, intent: 'REORDER_SOON' },

  // ---- Snacks ---- (strongest weekend spikes)
  { name: 'Maggi 2-Minute Noodles 4-Pack', skuCode: 'SNK-MAGGI-4P', category: 'Snacks', unit: 'pack',
    costPrice: 52, sellingPrice: 56, leadTimeDays: 3, isSeasonal: false, currentStock: 14,
    baseDaily: 12, weekendBoost: 1.5, trend: 0.002, intent: 'CRITICAL_STOCKOUT' },
  { name: 'Parle-G Biscuits 250g', skuCode: 'SNK-PARLEG-250', category: 'Snacks', unit: 'pack',
    costPrice: 22, sellingPrice: 25, leadTimeDays: 3, isSeasonal: false, currentStock: 40,
    baseDaily: 18, weekendBoost: 1.3, trend: 0.004, intent: 'CRITICAL_STOCKOUT' },
  { name: "Lay's Classic Salted 52g", skuCode: 'SNK-LAYS-52', category: 'Snacks', unit: 'pack',
    costPrice: 18, sellingPrice: 20, leadTimeDays: 3, isSeasonal: false, currentStock: 85,
    baseDaily: 9, weekendBoost: 1.6, trend: 0, intent: 'HEALTHY' },

  // ---- Beverages ----
  { name: 'Coca-Cola 750ml', skuCode: 'BEV-COKE-750', category: 'Beverages', unit: 'pack',
    costPrice: 36, sellingPrice: 40, leadTimeDays: 3, isSeasonal: false, currentStock: 55,
    baseDaily: 6, weekendBoost: 1.7, trend: -0.003, intent: 'HEALTHY' },
  { name: 'Rooh Afza Sharbat 750ml', skuCode: 'BEV-ROOH-750', category: 'Beverages', unit: 'pack',
    costPrice: 160, sellingPrice: 185, leadTimeDays: 7, isSeasonal: true, currentStock: 48,
    baseDaily: 0.4, weekendBoost: 1.2, trend: -0.004, intent: 'OVERSTOCKED' }, // summer drink, December lull
  { name: 'Brooke Bond Red Label Tea 500g', skuCode: 'BEV-TEA-500', category: 'Beverages', unit: 'pack',
    costPrice: 255, sellingPrice: 285, leadTimeDays: 5, isSeasonal: false, currentStock: 22,
    baseDaily: 2, weekendBoost: 1.15, trend: 0.002, intent: 'HEALTHY' },

  // ---- Personal Care ----
  { name: 'Surf Excel Easy Wash 1kg', skuCode: 'PRC-SURF-1KG', category: 'Personal Care', unit: 'kg',
    costPrice: 125, sellingPrice: 140, leadTimeDays: 5, isSeasonal: false, currentStock: 14,
    baseDaily: 2.2, weekendBoost: 1.4, trend: 0, intent: 'REORDER_SOON' },
  { name: 'Dettol Original Soap 4x125g', skuCode: 'PRC-DETTOL-4P', category: 'Personal Care', unit: 'pack',
    costPrice: 175, sellingPrice: 199, leadTimeDays: 6, isSeasonal: false, currentStock: 70,
    baseDaily: 0.5, weekendBoost: 1.1, trend: 0, intent: 'OVERSTOCKED' },
];

function buildSalesFor(product, profile, today) {
  const sales = [];
  for (let i = HISTORY_DAYS; i >= 1; i -= 1) {
    const date = addDays(today, -i);

    const daysElapsed = HISTORY_DAYS - i; // 0 for the oldest day
    const trendFactor = Math.max(0.1, 1 + profile.trend * daysElapsed);
    const weekendFactor = isWeekend(date) ? profile.weekendBoost : 1;
    const expected = profile.baseDaily * weekendFactor * trendFactor;

    const quantity = poisson(expected);
    if (quantity === 0) continue; // no sale logged that day, which is normal for slow movers

    sales.push({ product: product._id, quantity, date, unitPrice: product.sellingPrice });
  }
  return sales;
}

async function seed() {
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('Refusing to wipe a production database. Pass --force if you really mean it.');
    process.exit(1);
  }

  await connectDB();

  console.log('Clearing existing data...');
  await Promise.all([Product.deleteMany({}), Sale.deleteMany({})]);
  await Promise.all([Product.syncIndexes(), Sale.syncIndexes()]);

  // Strip the demand-model fields before inserting; they aren't part of the schema.
  const productDocs = CATALOGUE.map(({ baseDaily, weekendBoost, trend, intent, ...doc }) => doc);
  const products = await Product.insertMany(productDocs);

  // Back-date createdAt so the store "has had" these SKUs for the whole history window.
  // This goes through the raw driver because Mongoose treats createdAt as immutable.
  const today = todayInStoreTZ();
  await Product.collection.updateMany({}, { $set: { createdAt: addDays(today, -HISTORY_DAYS) } });

  const sales = products.flatMap((product, idx) => buildSalesFor(product, CATALOGUE[idx], today));
  await Sale.insertMany(sales);

  // Summary table, a quick check that the data looks sensible
  const summary = products.map((p, idx) => {
    const own = sales.filter((s) => s.product.equals(p._id));
    const units = own.reduce((sum, s) => sum + s.quantity, 0);
    return {
      sku: p.skuCode,
      stock: p.currentStock,
      'avg/day': Number((units / HISTORY_DAYS).toFixed(1)),
      'days of stock': units ? Number((p.currentStock / (units / HISTORY_DAYS)).toFixed(1)) : '∞',
      lead: p.leadTimeDays,
      intent: CATALOGUE[idx].intent,
    };
  });
  console.table(summary);

  // Demo logins, created only when the database has no users yet, so re-seeding
  // never deletes or resets real accounts. Change these passwords for anything public.
  if (!(await User.exists({}))) {
    const demo = [
      { name: 'Shop Owner', email: 'owner@kiranaprojector.local', role: 'owner', password: process.env.SEED_OWNER_PASSWORD || 'owner12345' },
      { name: 'Counter Staff', email: 'staff@kiranaprojector.local', role: 'staff', password: process.env.SEED_STAFF_PASSWORD || 'staff12345' },
    ];
    for (const { password, ...u } of demo) await User.create({ ...u, passwordHash: await User.hashPassword(password) });
    console.log('Demo logins created:');
    console.table(demo.map(({ email, role, password }) => ({ email, role, password })));
  } else {
    console.log('Users already exist, so no demo logins were created.');
  }
  console.log(`Seeded ${products.length} products and ${sales.length} sale records (${HISTORY_DAYS} days).`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
