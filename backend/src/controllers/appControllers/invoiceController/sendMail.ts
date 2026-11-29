const fs = require('fs');

const mongoose = require('mongoose');

import type { Request, Response } from 'express';

const mail = async (req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    result: null,
    message: 'Please Upgrade to Premium  Version to have full features',
  });
};

module.exports = mail;

export {};
