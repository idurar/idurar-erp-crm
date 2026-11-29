const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const create = require('./create');
const summary = require('./summary');

function modelController() {
  const Model = mongoose.model('Lead');
  const methods = createCRUDController('Lead');

  methods.create = (req, res) => create(Model, req, res);
  methods.summary = (req, res) => summary(Model, req, res);
  return methods;
}

module.exports = modelController();
