import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  enabled: {
    type: Boolean,
    default: true,
  },

  name: {
    type: String,
    required: true,
    trim: true,
  },
  sku: {
    type: String,
    trim: true,
    index: true,
  },
  image: {
    type: String,
    trim: true,
  },
  description: {
    type: String,
  },
  category: {
    type: mongoose.Schema.ObjectId,
    ref: 'ProductCategory',
    autopopulate: true,
  },
  price: {
    type: Number,
    required: true,
    default: 0,
  },
  costPrice: {
    type: Number,
    default: 0,
  },
  stockQuantity: {
    type: Number,
    default: 0,
  },
  reservedQuantity: {
    type: Number,
    default: 0,
  },
  minStock: {
    type: Number,
    default: 0,
  },
  unit: {
    type: String,
    default: 'pcs',
  },
  taxRate: {
    type: Number,
    default: 0,
  },
  trackStock: {
    type: Boolean,
    default: true,
  },
  allowBackorder: {
    type: Boolean,
    default: false,
  },
  // Kitchen routing target for KDS (kitchen = hot food/oven, barista = drinks).
  station: {
    type: String,
    enum: ['kitchen', 'barista', 'counter'],
    default: 'kitchen',
  },
  prepTime: {
    type: Number,
    default: 0,
  },
  // Modifier groups drive the in-POS option picker (size, milk, crust, ...).
  modifierGroups: [
    {
      name: { type: String, required: true },
      required: { type: Boolean, default: false },
      multiple: { type: Boolean, default: false },
      min: { type: Number, default: 0 },
      max: { type: Number, default: 1 },
      options: [
        {
          name: { type: String, required: true },
          priceDelta: { type: Number, default: 0 },
          isDefault: { type: Boolean, default: false },
        },
      ],
    },
  ],
  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  created: {
    type: Date,
    default: Date.now,
  },
  updated: {
    type: Date,
    default: Date.now,
  },
});

productSchema.plugin(require('mongoose-autopopulate'));

// availableQuantity = stockQuantity - reservedQuantity (what can be sold).
// Kept as a virtual for in-memory reads (POS menu, serializers). Dashboard
// queries compute it via $addFields aggregation instead of querying a virtual.
productSchema.virtual('availableQuantity').get(function (this: IProduct) {
  return (this.stockQuantity || 0) - (this.reservedQuantity || 0);
});

// Ensure virtuals (e.g. availableQuantity) are serialized in API responses.
productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

export interface IProduct {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  name: string;
  sku?: string;
  image?: string;
  description?: string;
  category?: string | { _id: string; name?: string };
  price: number;
  costPrice?: number;
  stockQuantity?: number;
  reservedQuantity?: number;
  minStock?: number;
  unit?: string;
  taxRate?: number;
  trackStock?: boolean;
  allowBackorder?: boolean;
  station?: 'kitchen' | 'barista' | 'counter';
  prepTime?: number;
  modifierGroups?: Array<{
    name: string;
    required?: boolean;
    multiple?: boolean;
    min?: number;
    max?: number;
    options: Array<{ name: string; priceDelta?: number; isDefault?: boolean }>;
  }>;
  createdBy?: string | { _id: string };
  created?: Date;
  updated?: Date;
  availableQuantity?: number;
}

const Product = mongoose.model<IProduct>('Product', productSchema);
module.exports = Product;

export {};
