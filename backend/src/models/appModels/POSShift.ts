import mongoose from 'mongoose';

/**
 * POS cash shift (drawer session).
 *
 * A shift starts when the cashier opens the drawer with a float and ends when
 * the drawer is counted and closed. Every settled POS order is tagged with the
 * open shift so the Z-report can reconcile cash/card totals against the
 * physical count.
 */
const posShiftSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },

  posId: {
    type: mongoose.Schema.ObjectId,
    ref: 'POS',
    required: true,
    index: true,
  },

  status: {
    type: String,
    enum: ['open', 'closed'],
    default: 'open',
    index: true,
  },

  openedBy: { type: mongoose.Schema.ObjectId, ref: 'Admin', autopopulate: true },
  closedBy: { type: mongoose.Schema.ObjectId, ref: 'Admin', autopopulate: true },

  openedAt: { type: Date, default: Date.now },
  closedAt: { type: Date },

  openingFloat: { type: Number, default: 0 },
  closingCash: { type: Number, default: 0 },
  expectedCash: { type: Number, default: 0 },
  difference: { type: Number, default: 0 },

  // Aggregated settlement figures, recomputed on close.
  totalSales: { type: Number, default: 0 },
  cashSales: { type: Number, default: 0 },
  cardSales: { type: Number, default: 0 },
  mobileSales: { type: Number, default: 0 },
  otherSales: { type: Number, default: 0 },
  tips: { type: Number, default: 0 },
  discounts: { type: Number, default: 0 },
  orders: { type: Number, default: 0 },
  cashDrops: { type: Number, default: 0 },

  notes: { type: String, default: '' },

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

posShiftSchema.plugin(require('mongoose-autopopulate'));

export interface IPOSShift {
  _id?: string;
  removed?: boolean;
  posId: string | { _id: string; name?: string };
  status?: 'open' | 'closed';
  openedBy?: string | { _id: string; name?: string };
  closedBy?: string | { _id: string; name?: string };
  openedAt?: Date;
  closedAt?: Date;
  openingFloat?: number;
  closingCash?: number;
  expectedCash?: number;
  difference?: number;
  totalSales?: number;
  cashSales?: number;
  cardSales?: number;
  mobileSales?: number;
  otherSales?: number;
  tips?: number;
  discounts?: number;
  orders?: number;
  cashDrops?: number;
  notes?: string;
  createdBy?: string | { _id: string };
  created?: Date;
  updated?: Date;
}

const POSShift = mongoose.model<IPOSShift>('POSShift', posShiftSchema);
module.exports = POSShift;

export {};
