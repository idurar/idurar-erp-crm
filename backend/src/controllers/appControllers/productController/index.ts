const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const summary = require('./summary');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

function modelController() {
  const Model = mongoose.model('Product');
  const methods = createCRUDController('Product');

  methods.create = async (req: Request, res: Response) => {
    const { name, sku, description, category, price, costPrice, stockQuantity, minStock, unit, taxRate, enabled } = req.body;

    const result = await new Model({
      name,
      sku,
      description,
      category,
      price,
      costPrice,
      stockQuantity,
      minStock,
      unit,
      taxRate,
      enabled: enabled !== undefined ? enabled : true,
      createdBy: (req as AuthenticatedRequest).admin?._id,
      created: new Date(),
      updated: new Date(),
    }).save();

    return res.status(200).json({
      success: true,
      result,
      message: 'Product created successfully',
    });
  };

  methods.summary = (req: Request, res: Response) => summary(Model, req, res);
  return methods;
}

module.exports = modelController();

export {};
