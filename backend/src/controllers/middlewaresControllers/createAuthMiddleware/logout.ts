const mongoose = require('mongoose');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const logout = async (req: Request, res: Response, { userModel }: { userModel: string }) => {
  const UserPassword = mongoose.model(userModel + 'Password');

  // const token = req.cookies[`token_${cloud._id}`];

  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Extract the token

  if (token)
    await UserPassword.findOneAndUpdate(
      { user: (req as AuthenticatedRequest).admin?._id },
      { $pull: { loggedSessions: token } },
      {
        new: true,
      }
    ).exec();
  else
    await UserPassword.findOneAndUpdate(
      { user: (req as AuthenticatedRequest).admin?._id },
      { loggedSessions: [] },
      {
        new: true,
      }
    ).exec();

  return res.json({
    success: true,
    result: {},
    message: 'Successfully logout',
  });
};

module.exports = logout;

export {};
