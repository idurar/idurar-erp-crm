import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  enabled: {
    type: Boolean,
    default: true,
  },

  taxName: {
    type: String,
    required: true,
  },
  taxValue: {
    type: Number,
    required: true,
  },
  isDefault: {
    type: Boolean,
    default: false,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

export interface ITaxes {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  taxName: string;
  taxValue: number;
  isDefault?: boolean;
  created?: Date;
}

const Taxes = mongoose.model<ITaxes>('Taxes', schema);
module.exports = Taxes;

export {};
