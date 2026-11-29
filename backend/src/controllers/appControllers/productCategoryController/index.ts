const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

function modelController() {
  const Model = mongoose.model('ProductCategory');
  const methods = createCRUDController('ProductCategory');

  methods.create = async (req: Request, res: Response) => {
    const { name, description, enabled } = req.body;

    const result = await new Model({
      name,
      description,
      enabled: enabled !== undefined ? enabled : true,
      createdBy: (req as AuthenticatedRequest).admin?._id,
      created: new Date(),
      updated: new Date(),
    }).save();

    return res.status(200).json({
      success: true,
      result,
      message: 'Product category created successfully',
    });
  };

  return methods;
}

module.exports = modelController();

export {};
