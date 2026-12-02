const { modelsFiles } = require('@/models/utils');

import mongoose from 'mongoose';
import type { Request, Response } from 'express';

const create = require('./create');
const read = require('./read');
const update = require('./update');
const remove = require('./remove');
const search = require('./search');
const filter = require('./filter');
const summary = require('./summary');
const listAll = require('./listAll');
const paginatedList = require('./paginatedList');

const createCRUDController = (modelName: string) => {
  if (!modelsFiles.includes(modelName)) {
    throw new Error(`Model ${modelName} does not exist`);
  }

  const Model = mongoose.model(modelName);
  let crudMethods = {
    create: (req: Request, res: Response) => create(Model, req, res),
    read: (req: Request, res: Response) => read(Model, req, res),
    update: (req: Request, res: Response) => update(Model, req, res),
    delete: (req: Request, res: Response) => remove(Model, req, res),
    list: (req: Request, res: Response) => paginatedList(Model, req, res),
    listAll: (req: Request, res: Response) => listAll(Model, req, res),
    search: (req: Request, res: Response) => search(Model, req, res),
    filter: (req: Request, res: Response) => filter(Model, req, res),
    summary: (req: Request, res: Response) => summary(Model, req, res),
  };
  return crudMethods;
};

module.exports = createCRUDController;

export {};
