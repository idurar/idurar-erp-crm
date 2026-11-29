const read = require('./read');
const updateProfile = require('./updateProfile');

const updatePassword = require('./updatePassword');
const updateProfilePassword = require('./updateProfilePassword');

import type { Request, Response } from 'express';

const createUserController = (userModel: string) => {
  let userController: Record<string, (req: Request, res: Response) => unknown> = {};

  userController.updateProfile = (req: Request, res: Response) => updateProfile(userModel, req, res);
  userController.updatePassword = (req: Request, res: Response) => updatePassword(userModel, req, res);
  userController.updateProfilePassword = (req: Request, res: Response) =>
    updateProfilePassword(userModel, req, res);

  userController.read = (req: Request, res: Response) => read(userModel, req, res);

  return userController;
};

module.exports = createUserController;

export {};
