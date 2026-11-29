const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const create = require('./create');
const summary = require('./summary');

function modelController() {
  const Model = mongoose.model('Lead');
  const methods = createCRUDController('Lead');

  methods.create = (req: any, res: any) => create(Model, req, res);
  methods.summary = (req: any, res: any) => summary(Model, req, res);
  return methods;
}

module.exports = modelController();

export {};
