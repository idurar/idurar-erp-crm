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

  name: {
    type: String,
    required: true,
  },
  phone: String,
  country: String,
  address: String,
  email: String,
  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  assigned: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  created: {
    type: Date,
    default: Date.now,
  },
  updated: {
    type: Date,
    default: Date.now,
  },
});

schema.plugin(require('mongoose-autopopulate'));

export interface IClient {
  _id?: string;
  removed?: boolean;
  enabled?: boolean;
  name: string;
  phone?: string;
  country?: string;
  address?: string;
  email?: string;
  createdBy?: string | { _id: string; name?: string; email?: string };
  assigned?: string | { _id: string; name?: string; email?: string };
  created?: Date;
  updated?: Date;
}

const Client = mongoose.model<IClient>('Client', schema);
module.exports = Client;

export {};
