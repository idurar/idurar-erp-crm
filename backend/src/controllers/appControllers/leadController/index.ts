const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const create = require('./create');
const summary = require('./summary');

import type { Request, Response } from 'express';

function modelController() {
  const Model = mongoose.model('Lead');
  const methods = createCRUDController('Lead');

  methods.create = (req: Request, res: Response) => create(Model, req, res);
  methods.summary = (req: Request, res: Response) => summary(Model, req, res);
  return methods;
}

module.exports = modelController();

export {};
