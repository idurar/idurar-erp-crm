import mongoose from 'mongoose';
const Schema = mongoose.Schema;

const bcrypt = require('bcryptjs');

const AdminPasswordSchema = new Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  user: { type: mongoose.Schema.ObjectId, ref: 'Admin', required: true, unique: true },
  password: {
    type: String,
    required: true,
  },
  salt: {
    type: String,
    required: true,
  },
  emailToken: String,
  resetToken: String,
  resetTokenExpires: Date,
  emailVerified: {
    type: Boolean,
    default: false,
  },
  authType: {
    type: String,
    default: 'email',
  },
  sessionVersion: {
    type: Number,
    default: 0,
  },
  loggedSessions: {
    type: [String],
    default: [],
  },
});

// AdminPasswordSchema.index({ user: 1 });
// generating a hash
AdminPasswordSchema.methods.generateHash = function (salt: string, password: string) {
  return bcrypt.hashSync(salt + password);
};

// checking if password is valid
AdminPasswordSchema.methods.validPassword = function (salt: string, userpassword: string) {
  return bcrypt.compareSync(salt + userpassword, this.password);
};

export interface IAdminPassword {
  _id?: string;
  removed?: boolean;
  user: string | { _id: string };
  password: string;
  salt: string;
  emailToken?: string;
  resetToken?: string;
  resetTokenExpires?: Date;
  emailVerified?: boolean;
  authType?: string;
  sessionVersion?: number;
  loggedSessions?: string[];
}

const AdminPassword = mongoose.model<IAdminPassword>('AdminPassword', AdminPasswordSchema);
module.exports = AdminPassword;

export {};
