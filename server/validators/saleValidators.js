import { z } from 'zod';
import { objectId } from './common.js';
import { addDays, todayInStoreTZ, toUTCDateOnly } from '../utils/dates.js';

const MAX_BACKDATE_DAYS = 365;

// Accepts "YYYY-MM-DD" (what <input type="date"> sends) and normalises to UTC midnight.
const saleDate = z.iso
  .date({ error: 'Date must be in YYYY-MM-DD format' })
  .transform((s) => toUTCDateOnly(new Date(`${s}T00:00:00.000Z`)))
  .refine((d) => d <= todayInStoreTZ(), { error: 'Sale date cannot be in the future' })
  .refine((d) => d >= addDays(todayInStoreTZ(), -MAX_BACKDATE_DAYS), {
    error: `Sale date cannot be more than ${MAX_BACKDATE_DAYS} days ago`,
  });

export const createSaleBody = z.strictObject({
  productId: objectId,
  quantity: z.number().int({ error: 'Quantity must be a whole number' }).min(1, { error: 'Quantity must be at least 1' }).max(10000),
  date: saleDate.optional(), // defaults to today in the store's timezone
});

// Daily sales sheet: many products, one date, saved together
export const bulkSalesBody = z.strictObject({
  date: saleDate.optional(),
  items: z
    .array(
      z.strictObject({
        productId: objectId,
        quantity: z.number().int({ error: 'Quantity must be a whole number' }).min(1, { error: 'Quantity must be at least 1' }).max(10000),
      })
    )
    .min(1, { error: 'Enter a quantity for at least one product' })
    .max(500),
});

export const listSalesQuery = z.object({
  productId: objectId.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
