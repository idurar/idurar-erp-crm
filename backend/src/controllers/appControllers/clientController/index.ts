const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

import type { Request, Response } from 'express';

const summary = require('./summary');

function modelController() {
  const Model = mongoose.model('Client');
  const methods = createCRUDController('Client');

  methods.summary = (req: Request, res: Response) => summary(Model, req, res);
  return methods;
}

module.exports = modelController();

export {};
