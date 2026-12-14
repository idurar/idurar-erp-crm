const Joi = require('joi');

const mongoose = require('mongoose');

const checkAndCorrectURL = require('./checkAndCorrectURL');
const sendMail = require('./sendMail');
const shortid = require('shortid');

const { useAppSettings } = require('@/settings');

import type { Request, Response } from 'express';

const RESET_REQUESTED_RESPONSE = {
  success: true,
  result: null,
  message: 'If an account exists for this email, a password-reset link has been sent.',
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

  const { error } = objectSchema.validate({ email });
  if (error) {
    return res.status(409).json({
      success: false,
      result: null,
      error: error,
      message: 'Invalid email.',
      errorMessage: error.message,
    });
  }

  const user = await User.findOne({ email: email, removed: false });
  if (!user) return respondResetRequested(res);

  const resetToken = shortid.generate();
  const updatedPassword = await UserPassword.findOneAndUpdate(
    { user: user._id, removed: false },
    { resetToken },
    {
      new: true,
    }
  ).exec();
  if (!updatedPassword) return respondResetRequested(res);

  const settings = useAppSettings();
  const idurar_app_email = settings['idurar_app_email'];
  const idurar_base_url = settings['idurar_base_url'];

  const url = checkAndCorrectURL(idurar_base_url);

  const link = url + '/resetpassword/' + user._id + '/' + resetToken;

  // Keep email-provider latency out of the response path to avoid a timing signal.
  void sendMail({
    email,
    name: user.name,
    link,
    subject: 'Reset your password | idurar',
    idurar_app_email,
    type: 'passwordVerfication',
  }).catch((error: unknown) => {
    console.error('Failed to send password reset email:', error);
  });

  return respondResetRequested(res);
};

module.exports = forgetPassword;

export {};
