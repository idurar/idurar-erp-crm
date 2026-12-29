const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { generate: uniqueId } = require('shortid');

import type { Request, Response } from 'express';

const updatePassword = async (userModel: string, req: Request, res: Response) => {
  const UserPassword = mongoose.model(userModel + 'Password');

  const reqUserName = userModel.toLowerCase();
  const userProfile = (req as unknown as Record<string, unknown>)[reqUserName] as {
    _id: string;
    email: string;
    name: string;
    surname: string;
    photo?: string;
    role?: string;
    enabled?: boolean;
  };

  if (!userProfile?._id || String(userProfile._id) !== req.params.id) {
    return res.status(403).json({
      success: false,
      result: null,
      message: 'You are not authorized to access this account.',
    });
  }

  let { password } = req.body as { password?: string };

  if (!password || password.length < 8)
    return res.status(400).json({
      msg: 'The password needs to be at least 8 characters long.',
    });

  const isDemo = process.env.DEMO === 'true';

  if (isDemo || userProfile.email === 'admin@admin.com') {
    return res.status(403).json({
      success: false,
      result: null,
      message: "you couldn't update demo password",
    });
  }

  const salt = uniqueId();

  const passwordHash = bcrypt.hashSync(salt + password);

  const UserPasswordData = {
    password: passwordHash,
    salt: salt,
  };

  const resultPassword = await UserPassword.findOneAndUpdate(
    { user: req.params.id, removed: false },
    { $set: UserPasswordData },
    {
      new: true, // return the new result instead of the old one
    }
  ).exec();

  // Code to handle the successful response

  if (!resultPassword) {
    return res.status(403).json({
      success: false,
      result: null,
      message: "User Password couldn't save correctly",
    });
  }

  return res.status(200).json({
    success: true,
    result: {},
    message: 'we update the password by this id: ' + userProfile._id,
  });
};

module.exports = updatePassword;

export {};
