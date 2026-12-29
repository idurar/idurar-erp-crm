const Joi = require('joi');
const mongoose = require('mongoose');
const shortid = require('shortid');

const checkAndCorrectURL = require('./checkAndCorrectURL');
const sendMail = require('./sendMail');
const { useAppSettings } = require('@/settings');

import type { Request, Response } from 'express';

const GENERIC_MESSAGE =
  'If an account exists for this email, a password-reset link has been sent.';

const EMAIL_COOLDOWN_MS = 2 * 60 * 1000;
const lastSentByEmail = new Map<string, number>();

const forgetPassword = async (
  req: Request,
  res: Response,
  { userModel }: { userModel: string }
) => {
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

  // Always return identical 200 immediately so body and timing cannot leak user existence
  res.status(200).json({
    success: true,
    result: null,
    message: GENERIC_MESSAGE,
  });

  setImmediate(async () => {
    try {
      const now = Date.now();
      const lastSent = lastSentByEmail.get(normalizedEmail);
      if (lastSent && now - lastSent < EMAIL_COOLDOWN_MS) {
        return;
      }

      const user = await User.findOne({ email: normalizedEmail, removed: false });
      if (!user) return;

      const databasePassword = await UserPassword.findOne({
        user: user._id,
        removed: false,
      });
      if (!databasePassword) return;

      lastSentByEmail.set(normalizedEmail, now);

      const resetToken = shortid.generate();
      await UserPassword.findOneAndUpdate(
        { user: user._id },
        { resetToken },
        { new: true }
      ).exec();

      const settings = useAppSettings();
      const idurar_app_email = settings['idurar_app_email'];
      const idurar_base_url = settings['idurar_base_url'];

      const url = checkAndCorrectURL(idurar_base_url);
      const link = url + '/resetpassword/' + user._id + '/' + resetToken;

      const mailResult = await sendMail({
        email: normalizedEmail,
        name: user.name,
        link,
        subject: 'Reset your password | idurar',
        idurar_app_email,
        type: 'passwordVerfication',
      });

      if (mailResult && typeof mailResult === 'object' && 'error' in mailResult && mailResult.error) {
        console.error('[forgetPassword] Mail provider error:', mailResult.error);
      }
    } catch (err) {
      console.error('[forgetPassword] Failed to process reset request:', err);
    }
  });
};

module.exports = forgetPassword;

export {};