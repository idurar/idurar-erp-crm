import mongoose from 'mongoose';

/**
 * POS order lifecycle.
 *
 * An order is created when items are added to the register. It can be:
 *   * held / parked (open tab) and resumed later,
 *   * sent to the kitchen (KDS) and tracked per item station,
 *   * settled (which creates an Invoice + Payment and deducts stock).
 *
 * Keeping orders separate from invoices lets the POS support open tabs, table
 * service, split billing and kitchen routing without polluting the accounting
 * Invoice collection.
 */

const orderItemModifierSchema = new mongoose.Schema(
  {
    group: { type: String, default: '' },
    option: { type: String, default: '' },
    priceDelta: { type: Number, default: 0 },
  },
  { _id: false }
);

const orderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.ObjectId,
    ref: 'Product',
  },
  itemName: { type: String, required: true },
  quantity: { type: Number, required: true, default: 1 },
  basePrice: { type: Number, required: true, default: 0 },
  price: { type: Number, required: true, default: 0 },
  total: { type: Number, required: true, default: 0 },
  modifiers: { type: [orderItemModifierSchema], default: [] },
  note: { type: String, default: '' },
  station: {
    type: String,
    enum: ['kitchen', 'barista', 'counter'],
    default: 'kitchen',
    index: true,
  },
  prepStatus: {
    type: String,
    enum: ['queued', 'preparing', 'ready', 'served'],
    default: 'queued',
    index: true,
  },
});

const paymentLineSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: ['cash', 'card', 'mobile', 'other'],
      default: 'cash',
    },
    amount: { type: Number, default: 0 },
    ref: { type: String, default: '' },
  },
  { _id: false }
);

const posOrderSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  enabled: {
    type: Boolean,
    default: true,
  },

  posId: {
    type: mongoose.Schema.ObjectId,
    ref: 'POS',
    required: true,
    index: true,
  },

  orderNumber: {
    type: Number,
    index: true,
  },

  orderType: {
    type: String,
    enum: ['dine_in', 'takeaway', 'delivery'],
    default: 'dine_in',
    index: true,
  },

  table: {
    type: mongoose.Schema.ObjectId,
    ref: 'POSTable',
    autopopulate: true,
  },

  customer: {
    _id: { type: mongoose.Schema.ObjectId, ref: 'Client' },
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
  },

  items: { type: [orderItemSchema], default: [] },

  subTotal: { type: Number, default: 0 },
  taxRate: { type: Number, default: 0 },
  taxTotal: { type: Number, default: 0 },
  serviceChargeRate: { type: Number, default: 0 },
  serviceCharge: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  tip: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  currency: { type: String, default: 'USD' },

  payments: { type: [paymentLineSchema], default: [] },
  paidTotal: { type: Number, default: 0 },
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'partially', 'paid'],
    default: 'unpaid',
    index: true,
  },

  status: {
    type: String,
    enum: ['open', 'held', 'preparing', 'ready', 'served', 'completed', 'cancelled'],
    default: 'open',
    index: true,
  },

  kitchenStatus: {
    type: String,
    enum: ['pending', 'in_progress', 'ready', 'served'],
    default: 'pending',
    index: true,
  },

  invoice: {
    type: mongoose.Schema.ObjectId,
    ref: 'Invoice',
  },

  shift: {
    type: mongoose.Schema.ObjectId,
    ref: 'POSShift',
    index: true,
  },

  loyaltyApplied: {
    type: Boolean,
    default: false,
  },

  notes: { type: String, default: '' },

  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin', required: true },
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

posOrderSchema.index({ posId: 1, status: 1, created: -1 });

posOrderSchema.plugin(require('mongoose-autopopulate'));

export interface IPOSOrderItemModifier {
  group?: string;
  option?: string;
  priceDelta?: number;
}

export interface IPOSOrderItem {
  _id?: string;
  product?: string | { _id: string; name?: string };
  itemName: string;
  quantity: number;
  basePrice: number;
  price: number;
  total: number;
  modifiers?: IPOSOrderItemModifier[];
  note?: string;
  station?: 'kitchen' | 'barista' | 'counter';
  prepStatus?: 'queued' | 'preparing' | 'ready' | 'served';
}

export interface IPOSOrder {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  posId: string | { _id: string; name?: string };
  orderNumber?: number;
  orderType?: 'dine_in' | 'takeaway' | 'delivery';
  table?: string | { _id: string; name?: string; number?: string };
  customer?: { _id?: string; name?: string; phone?: string };
  items?: IPOSOrderItem[];
  subTotal?: number;
  taxRate?: number;
  taxTotal?: number;
  serviceChargeRate?: number;
  serviceCharge?: number;
  discount?: number;
  tip?: number;
  total?: number;
  currency?: string;
  payments?: Array<{ method?: string; amount?: number; ref?: string }>;
  paidTotal?: number;
  paymentStatus?: 'unpaid' | 'partially' | 'paid';
  status?: 'open' | 'held' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled';
  kitchenStatus?: 'pending' | 'in_progress' | 'ready' | 'served';
  invoice?: string | { _id: string; number?: number };
  shift?: string | { _id: string };
  loyaltyApplied?: boolean;
  notes?: string;
  createdBy?: string | { _id: string };
  created?: Date;
  updated?: Date;
}

const POSOrder = mongoose.model<IPOSOrder>('POSOrder', posOrderSchema);
module.exports = POSOrder;

export {};
