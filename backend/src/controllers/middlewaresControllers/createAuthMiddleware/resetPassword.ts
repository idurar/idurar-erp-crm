const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const Joi = require('joi');
const mongoose = require('mongoose');

import type { Request, Response } from 'express';

const resetPassword = async (req: Request, res: Response, { userModel }: { userModel: string }) => {
  const UserPassword = mongoose.model(userModel + 'Password');
  const User = mongoose.model(userModel);
  const { password, userId, resetToken } = req.body;

  // validate
  const objectSchema = Joi.object({
    password: Joi.string().required(),
    userId: Joi.string().hex().length(24).required(),
    resetToken: Joi.string().required(),
  });

  const { error } = objectSchema.validate({ password, userId, resetToken });
  if (error) {
    return res.status(409).json({
      success: false,
      result: null,
      error: error,
      message: 'Invalid reset password object',
      errorMessage: error.message,
    });
  }

  const [databasePassword, user] = await Promise.all([
    UserPassword.findOne({ user: userId, removed: false }),
    User.findOne({ _id: userId, removed: false }).exec(),
  ]);

  if (!databasePassword || !user)
    return res.status(404).json({
      success: false,
      result: null,
      message: 'No account with this email has been registered.',
    });

  if (!user.enabled)
    return res.status(409).json({
      success: false,
      result: null,
      message: 'Your account is disabled, contact your account adminstrator',
    });

  const storedToken = databasePassword.resetToken;
  const tokenMatches =
    typeof storedToken === 'string' &&
    /^[0-9a-f]{64}$/.test(storedToken) &&
    /^[0-9a-f]{64}$/.test(resetToken) &&
    crypto.timingSafeEqual(Buffer.from(storedToken, 'hex'), Buffer.from(resetToken, 'hex'));

  const tokenExpiresAt = databasePassword.resetTokenExpires
    ? new Date(databasePassword.resetTokenExpires).getTime()
    : Number.NaN;
  const tokenExpired = !Number.isFinite(tokenExpiresAt) || tokenExpiresAt <= Date.now();

  if (!tokenMatches || tokenExpired)
    return res.status(403).json({
      success: false,
      result: null,
      message: 'Invalid or expired reset token',
    });

  const salt = crypto.randomBytes(16).toString('hex');
  const hashedPassword = bcrypt.hashSync(salt + password);

  const sessionVersion = Number.isInteger(databasePassword.sessionVersion)
    ? databasePassword.sessionVersion
    : 0;

  const token = jwt.sign(
    {
      id: userId,
      sessionVersion: sessionVersion + 1,
    },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  // Invalidate the reset token (single use) and every previously issued session.
  // Matching on the token makes consumption atomic: concurrent replays fail.
  // Bumping sessionVersion makes a concurrent login lose its session push.
  const updatedUserPassword = await UserPassword.findOneAndUpdate(
    {
      user: userId,
      removed: false,
      resetToken,
      resetTokenExpires: { $gt: new Date() },
    },
    {
      $set: {
        password: hashedPassword,
        salt: salt,
        emailVerified: true,
        loggedSessions: [token],
      },
      $inc: { sessionVersion: 1 },
      $unset: { resetToken: '', resetTokenExpires: '' },
    },
    {
      new: true,
    }
  ).exec();

  if (!updatedUserPassword)
    return res.status(403).json({
      success: false,
      result: null,
      message: 'Invalid or expired reset token',
    });

  return res.status(200).json({
    success: true,
    result: {
      _id: user._id,
      name: user.name,
      surname: user.surname,
      role: user.role,
      email: user.email,
      photo: user.photo,
      token: token,
      maxAge: req.body.remember ? 365 : null,
    },
    message: 'Successfully resetPassword user',
  });
};

module.exports = resetPassword;

export {};
