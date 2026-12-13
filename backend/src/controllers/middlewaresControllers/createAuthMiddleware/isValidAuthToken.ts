const jwt = require('jsonwebtoken');

const mongoose = require('mongoose');

import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const isValidAuthToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
  { userModel, jwtSecret = 'JWT_SECRET' }: { userModel: string; jwtSecret?: string }
) => {
  try {
    const UserPassword = mongoose.model(userModel + 'Password');
    const User = mongoose.model(userModel);

    // const token = req.cookies[`token_${cloud._id}`];
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Extract the token

    if (!token)
      return res.status(401).json({
        success: false,
        result: null,
        message: 'No authentication token, authorization denied.',
        jwtExpired: true,
      });

    const verified = jwt.verify(token, process.env[jwtSecret]);

    if (!verified)
      return res.status(401).json({
        success: false,
        result: null,
        message: 'Token verification failed, authorization denied.',
        jwtExpired: true,
      });

    const userPasswordPromise = UserPassword.findOne({ user: verified.id, removed: false });
    const userPromise = User.findOne({ _id: verified.id, removed: false });

    const [user, userPassword] = await Promise.all([userPromise, userPasswordPromise]);

    if (!user)
      return res.status(401).json({
        success: false,
        result: null,
        message: "User doens't Exist, authorization denied.",
        jwtExpired: true,
      });

    if (!userPassword)
      return res.status(401).json({
        success: false,
        result: null,
        message: 'User is already logout try to login, authorization denied.',
        jwtExpired: true,
      });

    const { loggedSessions, sessionVersion = 0 } = userPassword;
    const tokenSessionVersion = verified.sessionVersion ?? 0;

    if (!loggedSessions.includes(token) || tokenSessionVersion !== sessionVersion)
      return res.status(401).json({
        success: false,
        result: null,
        message: 'User is already logout try to login, authorization denied.',
        jwtExpired: true,
      });
    else {
      const reqUserName = userModel.toLowerCase();
      (req as unknown as Record<string, unknown>)[reqUserName] = user;
      next();
    }
  } catch (error: unknown) {
    const err = error as { message?: string };
    return res.status(500).json({
      success: false,
      result: null,
      message: err?.message,
      error: err,
      controller: 'isValidAuthToken',
      jwtExpired: true,
    });
  }
};

module.exports = isValidAuthToken;

export {};
