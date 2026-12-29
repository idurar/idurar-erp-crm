import mongoose from 'mongoose';

const posSchema = new mongoose.Schema({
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
  type: {
    type: String,
    enum: ['coffee_shop', 'pizza', 'restaurant', 'retail', 'custom'],
    default: 'coffee_shop',
  },
  // POS configuration
  config: {
    currency: { type: String, default: 'USD' },
    taxRate: { type: Number, default: 0 },
    serviceChargeRate: { type: Number, default: 0 },
    receiptFooter: { type: String },
    enableTips: { type: Boolean, default: true },
    tipPercentages: { type: [Number], default: [10, 15, 20] },
    requireCustomer: { type: Boolean, default: false },
    printReceipt: { type: Boolean, default: true },
    cashDrawerCode: { type: String },
  },
  // Categories for POS menu
  categories: [
    {
      name: { type: String, required: true },
      color: { type: String, default: '#52008c' },
      icon: { type: String },
      sortOrder: { type: Number, default: 0 },
    },
  ],
  // Sample products will be linked via Product model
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

posSchema.plugin(require('mongoose-autopopulate'));

export interface IPOSCategory {
  _id?: string;
  name: string;
  color?: string;
  icon?: string;
  sortOrder?: number;
}

export interface IPOSConfig {
  currency?: string;
  taxRate?: number;
  serviceChargeRate?: number;
  receiptFooter?: string;
  enableTips?: boolean;
  tipPercentages?: number[];
  requireCustomer?: boolean;
  printReceipt?: boolean;
  cashDrawerCode?: string;
}

export interface IPOS {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  name: string;
  type: 'coffee_shop' | 'pizza' | 'restaurant' | 'retail' | 'custom';
  config?: IPOSConfig;
  categories?: IPOSCategory[];
  createdBy?: string | { _id: string };
  created?: Date;
  updated?: Date;
}

const POS = mongoose.model<IPOS>('POS', posSchema);
module.exports = POS;

export {};