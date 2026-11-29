import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  enabled: {
    type: Boolean,
    default: true,
  },

  settingCategory: {
    type: String,
    required: true,
    lowercase: true,
  },
  settingKey: {
    type: String,
    lowercase: true,
    required: true,
  },
  settingValue: {
    type: mongoose.Schema.Types.Mixed,
  },
  valueType: {
    type: String,
    default: 'String',
  },
  isPrivate: {
    type: Boolean,
    default: false,
  },
  isCoreSetting: {
    type: Boolean,
    default: false,
  },
});

export interface ISetting {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  settingCategory: string;
  settingKey: string;
  settingValue?: unknown;
  valueType?: string;
  isPrivate?: boolean;
  isCoreSetting?: boolean;
}

const Setting = mongoose.model<ISetting>('Setting', settingSchema);
module.exports = Setting;

export {};
