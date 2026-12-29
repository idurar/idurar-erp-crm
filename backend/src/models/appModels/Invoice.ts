import mongoose from 'mongoose';

const invoiceSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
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
  content: String,
  recurring: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'annually', 'quarter'],
  },
  date: {
    type: Date,
    required: true,
  },
  expiredDate: {
    type: Date,
    required: true,
  },
  isGuest: { type: Boolean, default: false },
  client: {
    type: mongoose.Schema.ObjectId,
    ref: 'Client',
    required: function (this: any) {
      return !this.isGuest;
    },
    autopopulate: true,
  },
  converted: {
    from: {
      type: String,
      enum: ['quote', 'offer'],
    },
    offer: {
      type: mongoose.Schema.ObjectId,
      ref: 'Offer',
    },
    quote: {
      type: mongoose.Schema.ObjectId,
      ref: 'Quote',
    },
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
      // discount: {
      //   type: Number,
      //   default: 0,
      // },
      // taxRate: {
      //   type: Number,
      //   default: 0,
      // },
      // subTotal: {
      //   type: Number,
      //   default: 0,
      // },
      // taxTotal: {
      //   type: Number,
      //   default: 0,
      // },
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
  credit: {
    type: Number,
    default: 0,
  },
  discount: {
    type: Number,
    default: 0,
  },
  payment: [
    {
      type: mongoose.Schema.ObjectId,
      ref: 'Payment',
    },
  ],
  paymentStatus: {
    type: String,
    default: 'unpaid',
    enum: ['unpaid', 'paid', 'partially'],
  },
  isOverdue: {
    type: Boolean,
    default: false,
  },
  approved: {
    type: Boolean,
    default: false,
  },
  notes: {
    type: String,
  },
  status: {
    type: String,
    enum: ['draft', 'pending', 'sent', 'refunded', 'cancelled', 'on hold'],
    default: 'draft',
  },
  pdf: {
    type: String,
  },
  files: [
    {
      id: String,
      name: String,
      path: String,
      description: String,
      isPublic: {
        type: Boolean,
        default: true,
      },
    },
  ],
  updated: {
    type: Date,
    default: Date.now,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

invoiceSchema.plugin(require('mongoose-autopopulate'));

export interface IInvoiceItem {
  product?: string | { _id: string; name?: string };
  productSnapshot?: { name?: string; price?: number };
  itemName: string;
  description?: string;
  quantity: number;
  price: number;
  total: number;
}

export interface IInvoice {
  _id?: string;
  removed?: boolean;
  createdBy: string | { _id: string };
  number: number;
  year: number;
  content?: string;
  recurring?: 'daily' | 'weekly' | 'monthly' | 'annually' | 'quarter';
  date: Date;
  expiredDate: Date;
  client: string | { _id: string; name?: string };
  converted?: {
    from?: 'quote' | 'offer';
    offer?: string;
    quote?: string;
  };
  items?: IInvoiceItem[];
  taxRate?: number;
  subTotal?: number;
  taxTotal?: number;
  total?: number;
  currency?: string;
  credit?: number;
  discount?: number;
  payment?: string[];
  paymentStatus?: 'unpaid' | 'paid' | 'partially';
  isOverdue?: boolean;
  approved?: boolean;
  notes?: string;
  status?: 'draft' | 'pending' | 'sent' | 'refunded' | 'cancelled' | 'on hold';
  pdf?: string;
  files?: Array<{ id?: string; name?: string; path?: string; description?: string; isPublic?: boolean }>;
  created?: Date;
  updated?: Date;
}

const Invoice = mongoose.model<IInvoice>('Invoice', invoiceSchema);
module.exports = Invoice;

export {};
