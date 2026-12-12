import { todayISO } from './format.js';

/**
 * Sample CSV files the user can download, fill in, or import as-is to try the feature.
 * The sales sample is generated for the LAST 30 DAYS at download time, so importing it
 * always produces a live forecast (a fixed-date sample would go stale).
 */

const SAMPLE_PRODUCTS = [
  // skuCode, name, category, unit, currentStock, costPrice, sellingPrice, leadTimeDays, isSeasonal, avg daily sales (sample only)
  ['SNK-BHUJIA-200', "Haldiram's Aloo Bhujia 200g", 'Snacks', 'pack', 40, 48, 55, 3, 'no', 6],
  ['DRY-PANEER-200', 'Amul Paneer 200g', 'Dairy', 'pack', 12, 80, 95, 1, 'no', 5],
  ['BEV-FROOTI-600', 'Frooti Mango 600ml', 'Beverages', 'pack', 120, 30, 35, 3, 'yes', 2],
];

const PRODUCT_HEADER = 'skuCode,name,category,unit,currentStock,costPrice,sellingPrice,leadTimeDays,isSeasonal';

// Quote a cell only if needed (commas, quotes or newlines inside it)
const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCsv = (rows) => rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';

export function productsSampleCsv() {
  return `${PRODUCT_HEADER}\n${toCsv(SAMPLE_PRODUCTS.map((p) => p.slice(0, 9)))}`;
}

export function salesSampleCsv() {
  const today = new Date(`${todayISO()}T00:00:00Z`);
  const rows = [];
  for (let i = 30; i >= 1; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    const weekend = [0, 6].includes(d.getUTCDay());
    for (const [sku, , , , , , , , , avg] of SAMPLE_PRODUCTS) {
      // Deterministic wobble (±30%) plus a weekend lift, so the sample looks like real selling
      const wobble = 0.7 + ((i * 7 + sku.length * 13) % 7) / 10;
      const qty = Math.max(1, Math.round(avg * wobble * (weekend ? 1.4 : 1)));
      rows.push([d.toISOString().slice(0, 10), sku, qty]);
    }
  }
  return `date,skuCode,quantity\n${toCsv(rows)}`;
}

/** Triggers a browser download of `text` as a .csv file. */
export function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
