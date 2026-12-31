const Joi = require('joi');
const mongoose = require('mongoose');
const crypto = require('crypto');

const checkAndCorrectURL = require('./checkAndCorrectURL');
const sendMail = require('./sendMail');
const { useAppSettings } = require('@/settings');

import type { Request, Response } from 'express';

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const EMAIL_COOLDOWN_MS = 2 * 60 * 1000;
const lastSentByEmail = new Map<string, number>();

const RESET_REQUESTED_RESPONSE = {
  success: true,
  result: null,
  message: 'Check your email inbox , to reset your password',
};

const respondResetRequested = (res: Response) => res.status(200).json(RESET_REQUESTED_RESPONSE);

const forgetPassword = async (req: Request, res: Response, { userModel }: { userModel: string }) => {
  const UserPassword = mongoose.model(userModel + 'Password');
  const User = mongoose.model(userModel);
  const { email } = req.body;

  // validate
  const objectSchema = Joi.object({
    email: Joi.string()
      .email({ tlds: { allow: true } })
      .required(),
  });

  const { error, value } = objectSchema.validate({ email });
  if (error) {
    return res.status(409).json({
      success: false,
      result: null,
      error: error,
      message: 'Invalid email.',
      errorMessage: error.message,
    });
  }

  const normalizedEmail = String(value.email).trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail, removed: false });

  // Keep the public response identical whether or not the address is registered.
  if (!user) return respondResetRequested(res);

  const now = Date.now();
  const lastSent = lastSentByEmail.get(normalizedEmail);
  if (lastSent && now - lastSent < EMAIL_COOLDOWN_MS) {
    return respondResetRequested(res);
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetTokenExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  const databasePassword = await UserPassword.findOneAndUpdate(
    { user: user._id, removed: false },
    { $set: { resetToken, resetTokenExpires } },
    {
      new: true,
    }
  ).exec();

  if (!databasePassword) return respondResetRequested(res);

  lastSentByEmail.set(normalizedEmail, now);

  const settings = useAppSettings();
  const idurar_app_email = settings['idurar_app_email'];
  const idurar_base_url = settings['idurar_base_url'];

  const url = checkAndCorrectURL(idurar_base_url);

  const link = url + '/resetpassword/' + user._id + '/' + resetToken;

  try {
    const mailResult = await sendMail({
      email: normalizedEmail,
      name: user.name,
      link,
      subject: 'Reset your password | idurar',
      idurar_app_email,
      type: 'passwordVerfication',
    });

    if (mailResult && typeof mailResult === 'object' && 'error' in mailResult && mailResult.error) {
      console.error('Failed to send password reset email:', mailResult.error);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Failed to send password reset email: ${message}`);
  }

  return respondResetRequested(res);
};

module.exports = forgetPassword;

export {};