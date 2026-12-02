const schema = require('./schemaValidate');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

module.exports = async (Model: any, req: Request, res: Response) => {
  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      result: null,
      message: error.details[0]?.message,
    });
  }

  const result = await new Model({
    ...value,
    removed: false,
    createdBy: (req as AuthenticatedRequest).admin?._id,
  }).save();

  return res.status(200).json({
    success: true,
    result,
    message: 'Lead created successfully',
  });
};

export {};
