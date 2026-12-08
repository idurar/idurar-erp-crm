import mongoose from 'mongoose';

/**
 * POS loyalty account.
 *
 * Lightweight stamp-card style loyalty, keyed by phone number so staff can look
 * a customer up at checkout without creating a full CRM client. When the stamp
 * count reaches the reward threshold a free item can be marked on the order.
 */
const posLoyaltySchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },

  posId: {
    type: mongoose.Schema.ObjectId,
    ref: 'POS',
    index: true,
  },

  name: { type: String, default: '' },
  phone: {
    type: String,
    trim: true,
    index: true,
  },
  email: { type: String, default: '' },

  stamps: { type: Number, default: 0 },
  rewardThreshold: { type: Number, default: 9 },
  rewardsAvailable: { type: Number, default: 0 },
  totalRewards: { type: Number, default: 0 },

  totalOrders: { type: Number, default: 0 },
  totalSpent: { type: Number, default: 0 },
  lastOrderAt: { type: Date },

  favoriteItems: { type: [String], default: [] },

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

posLoyaltySchema.index({ posId: 1, phone: 1 });

posLoyaltySchema.plugin(require('mongoose-autopopulate'));

export interface IPOSLoyalty {
  _id?: string;
  removed?: boolean;
  posId?: string | { _id: string; name?: string };
  name?: string;
  phone?: string;
  email?: string;
  stamps?: number;
  rewardThreshold?: number;
  rewardsAvailable?: number;
  totalRewards?: number;
  totalOrders?: number;
  totalSpent?: number;
  lastOrderAt?: Date;
  favoriteItems?: string[];
  createdBy?: string | { _id: string };
  created?: Date;
  updated?: Date;
}

const POSLoyalty = mongoose.model<IPOSLoyalty>('POSLoyalty', posLoyaltySchema);
module.exports = POSLoyalty;

export {};
