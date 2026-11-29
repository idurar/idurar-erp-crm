const { modelsFiles } = require('@/models/utils');

const mongoose = require('mongoose');

const create = require('./create');
const read = require('./read');
const update = require('./update');
const remove = require('./remove');
const search = require('./search');
const filter = require('./filter');
const summary = require('./summary');
const listAll = require('./listAll');
const paginatedList = require('./paginatedList');

const createCRUDController = (modelName: any) => {
  if (!modelsFiles.includes(modelName)) {
    throw new Error(`Model ${modelName} does not exist`);
  }

  const Model = mongoose.model(modelName);
  let crudMethods = {
    create: (req: any, res: any) => create(Model, req, res),
    read: (req: any, res: any) => read(Model, req, res),
    update: (req: any, res: any) => update(Model, req, res),
    delete: (req: any, res: any) => remove(Model, req, res),
    list: (req: any, res: any) => paginatedList(Model, req, res),
    listAll: (req: any, res: any) => listAll(Model, req, res),
    search: (req: any, res: any) => search(Model, req, res),
    filter: (req: any, res: any) => filter(Model, req, res),
    summary: (req: any, res: any) => summary(Model, req, res),
  };
  return crudMethods;
};

module.exports = createCRUDController;

export {};
