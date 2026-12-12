import mongoose from 'mongoose';
import { CATEGORIES, UNITS } from '../config/constants.js';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    skuCode: {
      type: String,
      required: [true, 'SKU code is required'],
      unique: true, // creates a unique index; duplicates raise Mongo error code 11000
      uppercase: true,
      trim: true,
      match: [/^[A-Z0-9-]{3,20}$/, 'SKU code must be 3-20 chars: A-Z, 0-9 or hyphen'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: { values: CATEGORIES, message: '{VALUE} is not a valid category' },
    },
    currentStock: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Stock cannot be negative'],
    },
    unit: {
      type: String,
      required: true,
      enum: { values: UNITS, message: '{VALUE} is not a valid unit' },
    },
    costPrice: {
      type: Number,
      required: [true, 'Cost price is required'],
      min: [0, 'Cost price cannot be negative'],
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    // Days the supplier takes to deliver after an order. Drives the reorder point:
    // you must reorder while there is still enough stock to cover this window.
    leadTimeDays: {
      type: Number,
      required: true,
      default: 3,
      min: [1, 'Lead time must be at least 1 day'],
      max: [60, 'Lead time cannot exceed 60 days'],
    },
    // Seasonal items get the configurable festival/seasonal multiplier in forecasting.
    isSeasonal: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true, // createdAt / updatedAt
    toJSON: { virtuals: true }, // include virtuals in API responses
    toObject: { virtuals: true },
  }
);

// Derived values are virtuals rather than stored fields, so they can never fall out of sync.
productSchema.virtual('inventoryValue').get(function () {
  return Number((this.currentStock * this.costPrice).toFixed(2));
});

productSchema.virtual('marginPercent').get(function () {
  if (!this.sellingPrice) return 0;
  return Number((((this.sellingPrice - this.costPrice) / this.sellingPrice) * 100).toFixed(1));
});

// Cross-field rule: a kirana shouldn't sell below cost.
productSchema.pre('validate', function () {
  if (this.sellingPrice < this.costPrice) {
    this.invalidate('sellingPrice', 'Selling price cannot be lower than cost price');
  }
});

// Category filter index. Search uses a case-insensitive regex on name/skuCode instead of a
// $text index, because $text matches whole words only ("aash" would not find "Aashirvaad").
productSchema.index({ category: 1 });

export default mongoose.model('Product', productSchema);
