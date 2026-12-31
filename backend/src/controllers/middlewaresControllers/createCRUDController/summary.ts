const { buildFilterCondition } = require('@/utils/queryParams');

import type { Request, Response } from 'express';

const summary = async (Model: any, req: Request, res: Response) => {
  const filterCondition = buildFilterCondition(Model, req.query.filter, req.query.equal);
  if (!filterCondition) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Invalid filter',
    });
  }

  //  Query the database for a list of all results
  const countPromise = Model.countDocuments({
    removed: false,
  });

  const resultsPromise = Model.countDocuments({
    ...filterCondition,
    removed: false,
  });
  // Resolving both promises
  const [countFilter, countAllDocs] = await Promise.all([resultsPromise, countPromise]);

  if (countAllDocs > 0) {
    return res.status(200).json({
      success: true,
      result: { countFilter, countAllDocs },
      message: 'Successfully count all documents',
    });
  } else {
    return res.status(203).json({
      success: false,
      result: [],
      message: 'Collection is Empty',
    });
  }
};

module.exports = summary;

export {};
