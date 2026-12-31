const mongoose = require('mongoose');

const { buildFilterCondition, buildListSearch, buildSort, parseFields } = require('@/utils/queryParams');

const Model = mongoose.model('Invoice');

import type { Request, Response } from 'express';

const paginatedList = async (req: Request, res: Response) => {
  const query = req.query as unknown as Record<string, string>;
  const page = Number(query.page) || 1;
  const limit = parseInt(query.items ?? '10', 10) || 10;
  const skip = page * limit - limit;

  const sort = buildSort(Model, query.sortBy, query.sortValue, 'enabled');
  const fields = buildListSearch(Model, parseFields(query.fields), query.q);

  const filterCondition = buildFilterCondition(Model, query.filter, query.equal);
  if (!filterCondition) {
    return res.status(400).json({
      success: false,
      result: [],
      message: 'Invalid filter',
    });
  }

  //  Query the database for a list of all results
  const resultsPromise = Model.find({
    ...filterCondition,
    ...fields,
    removed: false,
  })
    .skip(skip)
    .limit(limit)
    .sort(sort)
    .populate('createdBy', 'name')
    .exec();

  // Counting the total documents
  const countPromise = Model.countDocuments({
    ...filterCondition,
    ...fields,
    removed: false,
  });

  // Resolving both promises
  const [result, count] = await Promise.all([resultsPromise, countPromise]);
  // Calculating total pages
  const pages = Math.ceil(count / limit);

  // Getting Pagination Object
  const pagination = { page, pages, count };
  if (count > 0) {
    return res.status(200).json({
      success: true,
      result,
      pagination,
      message: 'Successfully found all documents',
    });
  } else {
    return res.status(203).json({
      success: true,
      result: [],
      pagination,
      message: 'Collection is Empty',
    });
  }
};

module.exports = paginatedList;

export {};
