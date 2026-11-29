import mongoose from 'mongoose';

const quoteSchema = new mongoose.Schema({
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
  content: String,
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
    enum: ['draft', 'pending', 'sent', 'accepted', 'declined', 'expired'],
    default: 'draft',
  },
  pdf: {
    type: String,
  },
  notes: {
    type: String,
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

quoteSchema.plugin(require('mongoose-autopopulate'));

export interface IQuoteItem {
  product?: string | { _id: string; name?: string };
  productSnapshot?: { name?: string; price?: number };
  itemName: string;
  description?: string;
  quantity: number;
  price: number;
  total: number;
}

export interface IQuote {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  createdBy: string | { _id: string };
  number: number;
  year: number;
  content?: string;
  date: Date;
  expiredDate: Date;
  client: string | { _id: string; name?: string };
  items?: IQuoteItem[];
  taxRate?: number;
  subTotal?: number;
  taxTotal?: number;
  total?: number;
  currency?: string;
  discount?: number;
  status?: 'draft' | 'pending' | 'sent' | 'accepted' | 'declined' | 'expired';
  pdf?: string;
  notes?: string;
  created?: Date;
  updated?: Date;
}

const Quote = mongoose.model<IQuote>('Quote', quoteSchema);
module.exports = Quote;

export {};
