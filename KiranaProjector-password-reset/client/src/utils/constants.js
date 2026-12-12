// Mirrors server/config/constants.js. Kept in sync by hand (a shared package would be overkill here).
export const CATEGORIES = ['Staples', 'Dairy', 'Snacks', 'Beverages', 'Personal Care'];
export const UNITS = ['kg', 'L', 'pack'];

export const STOCK_FILTERS = [
  { value: 'stockout_risk', label: 'Stockout Risk' },
  { value: 'healthy', label: 'Healthy' },
  { value: 'overstocked', label: 'Overstocked' },
];

export const STATUS_META = {
  CRITICAL_STOCKOUT: { label: 'Critical', className: 'bg-red-100 text-red-800 ring-red-200' },
  REORDER_SOON: { label: 'Reorder Soon', className: 'bg-amber-100 text-amber-800 ring-amber-200' },
  HEALTHY: { label: 'Healthy', className: 'bg-emerald-100 text-emerald-800 ring-emerald-200' },
  OVERSTOCKED: { label: 'Overstocked', className: 'bg-sky-100 text-sky-800 ring-sky-200' },
};
