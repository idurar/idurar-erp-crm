const mongoose = require('mongoose');

const Model = mongoose.model('Invoice');

import type { Request, Response } from 'express';

const paginatedList = async (req: Request, res: Response) => {
  const query = req.query as unknown as Record<string, string>;
  const page = Number(query.page) || 1;
  const limit = parseInt(query.items ?? '10', 10) || 10;
  const skip = page * limit - limit;

  const sortBy = query.sortBy || 'enabled';
  const sortValue = Number(query.sortValue) || -1;
  const filter = query.filter;
  const equal = query.equal;

  const fieldsArray = query.fields ? query.fields.split(',') : [];

  let fields: any;

  fields = fieldsArray.length === 0 ? {} : { $or: [] };

  for (const field of fieldsArray) {
    fields.$or.push({ [field]: { $regex: new RegExp(String(query.q ?? ''), 'i') } });
  }

  let filterCondition: Record<string, unknown> = {};
  if (filter && equal !== undefined) {
    filterCondition = { [filter]: equal };
  }

  //  Query the database for a list of all results
  const resultsPromise = Model.find({
    removed: false,
    ...filterCondition,
    ...fields,
  })
    .skip(skip)
    .limit(limit)
    .sort({ [sortBy]: sortValue })
    .populate('createdBy', 'name')
    .exec();

  // Counting the total documents
  const countPromise = Model.countDocuments({
    removed: false,
    ...filterCondition,
    ...fields,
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
