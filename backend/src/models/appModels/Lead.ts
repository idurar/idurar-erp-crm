const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  enabled: {
    type: Boolean,
    default: true,
  },

  firstName: {
    type: String,
    required: true,
  },
  lastName: {
    type: String,
    required: true,
  },
  email: String,
  phone: String,
  company: String,
  jobTitle: String,
  address: String,
  country: String,
  status: {
    type: String,
    enum: ['new', 'reached', 'interested', 'not interested'],
    default: 'new',
  },
  notes: String,
  source: String,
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

schema.plugin(require('mongoose-autopopulate'));

const Lead: any = mongoose.model('Lead', schema);
module.exports = Lead;

export {};
