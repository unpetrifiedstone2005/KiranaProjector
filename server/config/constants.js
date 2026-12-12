// Single source of truth for enums, shared by models, validators and the seed script.
// Keeping them here means a new category is added in exactly one place.

export const CATEGORIES = Object.freeze([
  'Staples',
  'Dairy',
  'Snacks',
  'Beverages',
  'Personal Care',
]);

export const UNITS = Object.freeze(['kg', 'L', 'pack']);

// Output labels of the forecast engine (Phase 2), ordered by urgency.
export const STOCK_STATUS = Object.freeze({
  CRITICAL_STOCKOUT: 'CRITICAL_STOCKOUT',
  REORDER_SOON: 'REORDER_SOON',
  HEALTHY: 'HEALTHY',
  OVERSTOCKED: 'OVERSTOCKED',
});

// owner: everything (products, imports, users). staff: view, log sales, receive deliveries.
export const ROLES = Object.freeze(['owner', 'staff']);
