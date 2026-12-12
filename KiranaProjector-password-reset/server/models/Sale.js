import mongoose from 'mongoose';
import { toUTCDateOnly, todayInStoreTZ } from '../utils/dates.js';

/**
 * One sale log entry for a SKU on a given day.
 *
 * `date` uses date-only semantics: it is always stored as 00:00:00.000 UTC of the
 * calendar day the sale belongs to. This keeps "group sales by day" exact and
 * avoids IST/UTC drift (midnight IST is 18:30 UTC of the *previous* day).
 */
const saleSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product reference is required'],
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    date: {
      type: Date,
      required: true,
      default: () => todayInStoreTZ(),
      set: (value) => toUTCDateOnly(value),
    },
    // Snapshot of the price at sale time, so revenue history stays correct even
    // after the product's selling price is edited later.
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

saleSchema.virtual('totalAmount').get(function () {
  return Number((this.quantity * this.unitPrice).toFixed(2));
});

// The forecast engine's hot query is "sales of product X in the last N days".
// This compound index answers it without a collection scan.
saleSchema.index({ product: 1, date: -1 });

export default mongoose.model('Sale', saleSchema);
