const mongoose = require('mongoose');

const inventoryStockSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },

  product: {
    type: mongoose.Schema.ObjectId,
    ref: 'Product',
    required: true,
    autopopulate: true,
    index: true,
  },
  type: {
    type: String,
    enum: ['in', 'out', 'adjustment'],
    required: true,
    index: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: 0,
  },
  unitCost: {
    type: Number,
    default: 0,
  },
  costTotal: {
    type: Number,
    default: 0,
  },
  reference: {
    type: String,
    index: true,
  },
  referenceModel: {
    type: String,
  },
  notes: {
    type: String,
  },
  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  created: {
    type: Date,
    default: Date.now,
    index: true,
  },
  updated: {
    type: Date,
    default: Date.now,
  },
});

inventoryStockSchema.index({ product: 1, created: -1 });
inventoryStockSchema.index({ referenceModel: 1, reference: 1 });

inventoryStockSchema.plugin(require('mongoose-autopopulate'));
const InventoryStock: any = mongoose.model('InventoryStock', inventoryStockSchema);
module.exports = InventoryStock;

export {};
