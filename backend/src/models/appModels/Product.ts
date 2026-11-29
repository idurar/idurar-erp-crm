const mongoose = require('mongoose');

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

// availableQuantity = stockQuantity - reservedQuantity (what can be sold)
productSchema.virtual('availableQuantity').get(function (this: any) {
  return (this.stockQuantity || 0) - (this.reservedQuantity || 0);
});

// Ensure virtuals (e.g. availableQuantity) are serialized in API responses.
productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

productSchema.plugin(require('mongoose-autopopulate'));
const Product: any = mongoose.model('Product', productSchema);
module.exports = Product;

export {};
