import mongoose from 'mongoose';

const salesOrderSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  enabled: {
    type: Boolean,
    default: true,
  },

  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin', required: true },
  number: {
    type: Number,
    required: true,
  },
  year: {
    type: Number,
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  expiredDate: {
    type: Date,
    required: true,
  },
  client: {
    type: mongoose.Schema.ObjectId,
    ref: 'Client',
    required: true,
    autopopulate: true,
  },
  items: [
    {
      product: {
        type: mongoose.Schema.ObjectId,
        ref: 'Product',
        autopopulate: true,
      },
      productSnapshot: {
        name: String,
        price: Number,
      },
      itemName: {
        type: String,
        required: true,
      },
      description: {
        type: String,
      },
      quantity: {
        type: Number,
        default: 1,
        required: true,
      },
      price: {
        type: Number,
        required: true,
      },
      total: {
        type: Number,
        required: true,
      },
    },
  ],
  taxRate: {
    type: Number,
    default: 0,
  },
  subTotal: {
    type: Number,
    default: 0,
  },
  taxTotal: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  currency: {
    type: String,
    default: 'NA',
    uppercase: true,
    required: true,
  },
  discount: {
    type: Number,
    default: 0,
  },
  status: {
    type: String,
    enum: ['draft', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'invoiced'],
    default: 'draft',
  },
  notes: {
    type: String,
  },
  convertedInvoice: {
    type: mongoose.Schema.ObjectId,
    ref: 'Invoice',
  },
  updated: {
    type: Date,
    default: Date.now,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

salesOrderSchema.plugin(require('mongoose-autopopulate'));

export interface ISalesOrderItem {
  product?: string | { _id: string; name?: string };
  productSnapshot?: { name?: string; price?: number };
  itemName: string;
  description?: string;
  quantity: number;
  price: number;
  total: number;
}

export interface ISalesOrder {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  createdBy: string | { _id: string };
  number: number;
  year: number;
  date: Date;
  expiredDate: Date;
  client: string | { _id: string; name?: string };
  items?: ISalesOrderItem[];
  taxRate?: number;
  subTotal?: number;
  taxTotal?: number;
  total?: number;
  currency?: string;
  discount?: number;
  status?: 'draft' | 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'invoiced';
  notes?: string;
  convertedInvoice?: string;
  created?: Date;
  updated?: Date;
}

const SalesOrder = mongoose.model<ISalesOrder>('SalesOrder', salesOrderSchema);
module.exports = SalesOrder;

export {};