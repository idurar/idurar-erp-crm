const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

import type { Request, Response } from 'express';

const authUser = async (
  req: Request,
  res: Response,
  { user, databasePassword, password, UserPasswordModel }: { user: any; databasePassword: any; password: string; UserPasswordModel: any }
) => {
  if (!databasePassword)
    return res.status(403).json({
      success: false,
      result: null,
      message: 'Invalid credentials.',
    });

  const isMatch = await bcrypt.compare(databasePassword.salt + password, databasePassword.password);

  if (!isMatch)
    return res.status(403).json({
      success: false,
      result: null,
      message: 'Invalid credentials.',
    });

  const sessionVersion = Number.isInteger(databasePassword.sessionVersion)
    ? databasePassword.sessionVersion
    : 0;

  const token = jwt.sign(
    {
      id: user._id,
      sessionVersion,
    },
    process.env.JWT_SECRET,
    { expiresIn: req.body.remember ? 365 * 24 + 'h' : '24h' }
  );

  // A password reset bumps sessionVersion and replaces loggedSessions. Only push
  // this token if the version verified above is still current, so a login that
  // started before the reset cannot re-add a pre-reset session afterwards.
  const sessionVersionFilter =
    sessionVersion === 0
      ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] }
      : { sessionVersion };

  const updatedUserPassword = await UserPasswordModel.findOneAndUpdate(
    { user: user._id, removed: false, ...sessionVersionFilter },
    { $push: { loggedSessions: token } },
    {
      new: true,
    }
  ).exec();

  if (!updatedUserPassword)
    return res.status(403).json({
      success: false,
      result: null,
      message: 'Invalid credentials.',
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
    message: 'Successfully login user',
  });
};

module.exports = authUser;

export {};
