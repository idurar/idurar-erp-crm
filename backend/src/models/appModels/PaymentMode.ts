import mongoose from 'mongoose';

const paymentModeSchema = new mongoose.Schema({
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
  },
  description: {
    type: String,
    required: true,
  },
  ref: {
    type: String,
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

export interface IPaymentMode {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  name: string;
  description: string;
  ref?: string;
  isDefault?: boolean;
  created?: Date;
}

const PaymentMode = mongoose.model<IPaymentMode>('PaymentMode', paymentModeSchema);
module.exports = PaymentMode;

export {};
