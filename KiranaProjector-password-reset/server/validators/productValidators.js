import { z } from 'zod';
import { CATEGORIES, UNITS } from '../config/constants.js';

/**
 * Field rules shared by create and update. Defaults are deliberately NOT set here:
 * Zod 4 applies defaults even inside .partial(), so a PATCH of { name } would silently
 * reset currentStock to 0. Defaults are added only on the create schema.
 */
const fields = {
  name: z.string().trim().min(2, { error: 'Name must be at least 2 characters' }).max(100),
  skuCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, { error: 'SKU code must be 3-20 chars: letters, digits or hyphen' }),
  category: z.enum(CATEGORIES, { error: `Category must be one of: ${CATEGORIES.join(', ')}` }),
  currentStock: z.number().int({ error: 'Stock must be a whole number' }).min(0, { error: 'Stock cannot be negative' }),
  unit: z.enum(UNITS, { error: `Unit must be one of: ${UNITS.join(', ')}` }),
  costPrice: z.number().min(0, { error: 'Cost price cannot be negative' }),
  sellingPrice: z.number().min(0, { error: 'Selling price cannot be negative' }),
  leadTimeDays: z.number().int().min(1, { error: 'Lead time must be at least 1 day' }).max(60),
  isSeasonal: z.boolean(),
};

const priceRule = (d) => d.sellingPrice === undefined || d.costPrice === undefined || d.sellingPrice >= d.costPrice;
const priceRuleError = { error: 'Selling price cannot be lower than cost price', path: ['sellingPrice'] };

// strictObject rejects unknown keys, so a client can't sneak in e.g. { createdAt }
export const createProductBody = z
  .strictObject({
    ...fields,
    currentStock: fields.currentStock.default(0),
    leadTimeDays: fields.leadTimeDays.default(3),
    isSeasonal: fields.isSeasonal.default(false),
  })
  .refine(priceRule, priceRuleError);

// On update the price rule can only be checked here if both prices are sent;
// the Mongoose pre-validate hook checks it against the stored values otherwise.
export const updateProductBody = z
  .strictObject(fields)
  .partial()
  .refine((d) => Object.keys(d).length > 0, { error: 'Provide at least one field to update' })
  .refine(priceRule, priceRuleError);

export const listProductsQuery = z.object({
  search: z.string().trim().max(50).optional(),
  category: z.enum(CATEGORIES).optional(),
  // UI filter groups: stockout_risk = CRITICAL_STOCKOUT + REORDER_SOON
  stockStatus: z.enum(['stockout_risk', 'healthy', 'overstocked']).optional(),
  festival: z.stringbool().default(false),
});

export const restockBody = z.strictObject({
  // Optional: if omitted, the engine's recommended quantity is used
  quantity: z.number().int().min(1, { error: 'Restock quantity must be at least 1' }).max(100000).optional(),
});
